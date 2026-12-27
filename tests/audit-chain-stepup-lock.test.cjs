const fs = require('fs')
const path = require('path')
const os = require('os')
const assert = require('assert')
const { EventEmitter } = require('events')

const dbHelper = require('../src/database/db.cjs')
const authService = require('../src/main/services/authService.cjs')
const auditUtils = require('../src/main/utils/auditUtils.cjs')
const keyManager = require('../src/main/services/keyManager.cjs')

function createHarness() {
  const handlers = new Map()
  const mockIpcMain = {
    handle: (channel, fn) => handlers.set(channel, fn)
  }

  require('../src/main/ipc/auth.ipc.cjs').register(mockIpcMain)
  require('../src/main/ipc/customers.ipc.cjs').register(mockIpcMain)
  require('../src/main/ipc/backup.ipc.cjs').register(mockIpcMain)
  require('../src/main/ipc/security.ipc.cjs').register(mockIpcMain)
  require('../src/main/ipc/settings.ipc.cjs').register(mockIpcMain)

  const sender = new EventEmitter()
  sender.id = 9901
  sender.isDestroyed = () => false
  return { handlers, event: { sender } }
}

async function runTests() {
  console.log('======================================================================')
  console.log('--- STARTING AUDIT CHAIN, STEP-UP AUTH & IDLE LOCK TESTS ---')
  console.log('======================================================================')

  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omega_sec_test_'))
  const dbPath = path.join(rootTmp, 'omega_service_station.db')

  try {
    dbHelper.setCustomDbPath(dbPath)
    dbHelper.initDb(dbPath)
    authService.resetLoginThrottle()

    const { handlers, event } = createHarness()

    // 1. Setup Owner & generate multiple audit events
    const admin = await handlers.get('auth:setupAdmin')(event, {
      username: 'sec_owner',
      password: 'OwnerPassword123!',
      displayName: 'Security Owner'
    })
    assert.strictEqual(admin.role, 'admin_owner')

    // First-run initial Recovery Key is readable before acknowledgement
    const initKey = await handlers.get('security:getInitialRecoveryKey')(event)
    assert.ok(initKey.recoveryKey.startsWith('OMEGA-'))

    await handlers.get('security:acknowledgeRecoveryKey')(event)
    await handlers.get('security:finishFirstRunSetup')(event)

    // Once acknowledged & setup finished, unauthenticated reveal must be blocked
    await assert.rejects(
      () => handlers.get('security:getInitialRecoveryKey')(event),
      /Step-up password verification required/i
    )

    // Create a manual backup & customer to grow audit chain
    await handlers.get('customers:create')(event, { fullName: 'Walk-in Guest', phone: '0771112222' })
    const bak = await handlers.get('backup:create')(event)
    console.log('✓ Test 1: Setup, recovery key lock-down, and chained operations completed.')

    // 2. Verify Step-Up Admin Password on sensitive operations
    await assert.rejects(
      () => handlers.get('security:revealRecoveryKey')(event, { adminPassword: 'WrongPassword!' }),
      /Incorrect password/i
    )
    const revealed = await handlers.get('security:revealRecoveryKey')(event, { adminPassword: 'OwnerPassword123!' })
    assert.strictEqual(revealed.recoveryKey, initKey.recoveryKey)

    await assert.rejects(
      () => handlers.get('backup:restore')(event, { filePath: bak.backupPath, adminPassword: 'WrongPassword!' }),
      /Incorrect password/i
    )
    const restoreRes = await handlers.get('backup:restore')(event, {
      filePath: bak.backupPath,
      adminPassword: 'OwnerPassword123!'
    })
    assert.strictEqual(restoreRes.success, true)

    // Direct tampering of protected backup settings via settings:update must be rejected
    await assert.rejects(
      () => handlers.get('settings:update')(event, { key: 'auto_backup_dir', value: 'C:\\Hijacked' }),
      /managed by the secure backup engine/i
    )
    console.log('✓ Test 2: Step-up Admin password confirmation & protected settings guard passed.')

    // 3. Verify Server-Enforced Idle Auto-Lock rejects protected IPC calls
    const lockRes = await handlers.get('auth:lockSession')(event)
    assert.strictEqual(lockRes.locked, true)

    const currentWhileLocked = await handlers.get('auth:getCurrentUser')(event)
    assert.strictEqual(currentWhileLocked.locked, true)

    const blockedWhileLocked = [
      ['customers:list', {}],
      ['backup:create', undefined],
      ['security:getStatus', undefined],
      ['settings:getAll', undefined]
    ]
    for (const [channel, arg] of blockedWhileLocked) {
      await assert.rejects(
        () => handlers.get(channel)(event, arg),
        /SESSION_LOCKED/i,
        `Channel "${channel}" must reject when window session is locked`
      )
    }

    // Wrong password cannot unlock
    await assert.rejects(
      () => handlers.get('auth:unlockSession')(event, { password: 'WrongPassword!' }),
      /Incorrect password/i
    )
    assert.strictEqual((await handlers.get('auth:getCurrentUser')(event)).locked, true)

    // Correct password unlocks and restores IPC access
    const unlockRes = await handlers.get('auth:unlockSession')(event, { password: 'OwnerPassword123!' })
    assert.strictEqual(unlockRes.success, true)
    assert.strictEqual(unlockRes.user.locked, false)
    const custList = await handlers.get('customers:list')(event, {})
    assert.ok(Array.isArray(custList) && custList.length >= 1)
    console.log('✓ Test 3: Server-enforced Idle Auto-Lock & unlock verification passed.')

    // 4. Tamper-Evident Audit Log SHA-256 Hash Chain verification & tampering detection
    const cleanVerify = await handlers.get('security:verifyAuditLog')(event)
    assert.strictEqual(cleanVerify.valid, true)
    assert.ok(cleanVerify.chainedRows >= 5)

    // Test tampering on a middle row
    const db = dbHelper.getDb()
    const targetRow = db.prepare("SELECT id, details_json FROM audit_log WHERE row_hash IS NOT NULL ORDER BY id ASC LIMIT 1 OFFSET 1").get()
    assert.ok(targetRow)

    db.prepare('UPDATE audit_log SET details_json = ? WHERE id = ?').run('{"tampered":true}', targetRow.id)
    const tamperedVerify = auditUtils.verifyAuditChain()
    assert.strictEqual(tamperedVerify.valid, false)
    assert.strictEqual(tamperedVerify.brokenAtId, targetRow.id)

    // Restore field then test deleting trailing row -> tip mismatch must catch it!
    db.prepare('UPDATE audit_log SET details_json = ? WHERE id = ?').run(targetRow.details_json, targetRow.id)
    assert.strictEqual(auditUtils.verifyAuditChain().valid, true)

    const lastRow = db.prepare('SELECT id FROM audit_log ORDER BY id DESC LIMIT 1').get()
    db.prepare('DELETE FROM audit_log WHERE id = ?').run(lastRow.id)
    const tailDeletedVerify = auditUtils.verifyAuditChain()
    assert.strictEqual(tailDeletedVerify.valid, false)
    assert.ok(/Trailing audit log records/i.test(tailDeletedVerify.reason))
    console.log('✓ Test 4: SHA-256 audit hash chain verification & edit/delete tamper detection passed.')

    console.log('======================================================================')
    console.log('ALL AUDIT CHAIN, STEP-UP AUTH & IDLE LOCK TESTS PASSED!')
    console.log('======================================================================')
  } finally {
    dbHelper.closeDb()
    fs.rmSync(rootTmp, { recursive: true, force: true })
  }
}

runTests().catch((err) => {
  console.error('AUDIT/STEPUP/LOCK TEST FAILED:', err)
  process.exit(1)
})
