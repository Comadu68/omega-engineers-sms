const path = require('path')
const fs = require('fs')
const os = require('os')
const assert = require('assert')
const { EventEmitter } = require('events')
const Module = require('module')

const testRootDir = path.join(os.tmpdir(), `omega_ipc_settings_backup_${Date.now()}_${process.pid}`)
const testHomeDir = path.join(testRootDir, 'home')
const testDocsDir = path.join(testHomeDir, 'Documents')
const testDataDir = path.join(testRootDir, 'data')
const testBackupDir = path.join(testRootDir, 'backups')
fs.mkdirSync(testDocsDir, { recursive: true })
fs.mkdirSync(testDataDir, { recursive: true })
fs.mkdirSync(testBackupDir, { recursive: true })

process.env.USERPROFILE = testHomeDir
process.env.HOME = testHomeDir
process.env.OMEGA_BACKUP_DIR = testBackupDir

const testDbPath = path.join(testDataDir, 'test_ipc_settings_backup.db')
const dbHelper = require('../src/database/db.cjs')
dbHelper.initDb(testDbPath)

const authService = require('../src/main/services/authService.cjs')
const authIpc = require('../src/main/ipc/auth.ipc.cjs')
const mechanicService = require('../src/main/services/mechanicService.cjs')
const { MODULE_PERMISSIONS, canAccessModule, canPerformAction } = require('../src/shared/permissions.cjs')

function createMockIpcEnvironment() {
  const handlers = new Map()
  const mockIpcMain = {
    handle(channel, listener) {
      handlers.set(channel, listener)
    }
  }

  let nextWebContentsId = 200
  function createMockWebContents() {
    const emitter = new EventEmitter()
    let destroyed = false
    return Object.assign(emitter, {
      id: ++nextWebContentsId,
      isDestroyed: () => destroyed,
      destroy: () => {
        destroyed = true
        emitter.emit('destroyed')
      }
    })
  }

  function createClient(webContents) {
    return {
      webContents,
      invoke: async (channel, ...args) => {
        const handler = handlers.get(channel)
        if (!handler) throw new Error(`No IPC handler registered for channel: ${channel}`)
        return await handler({ sender: webContents }, ...args)
      }
    }
  }

  const originalLoad = Module._load
  Module._load = function (request) {
    if (request === 'electron') {
      return {
        ipcMain: mockIpcMain,
        dialog: { showOpenDialog: async () => ({ canceled: true, filePaths: [] }) },
        app: { getPath: (name) => (name === 'documents' ? testDocsDir : testDataDir) }
      }
    }
    return originalLoad.apply(this, arguments)
  }

  try {
    const settingsIpc = require('../src/main/ipc/settings.ipc.cjs')
    const backupIpc = require('../src/main/ipc/backup.ipc.cjs')
    const mechanicsIpc = require('../src/main/ipc/mechanics.ipc.cjs')
    authIpc.register(mockIpcMain)
    settingsIpc.register()
    backupIpc.register()
    mechanicsIpc.register()
  } finally {
    Module._load = originalLoad
  }

  return { createMockWebContents, createClient }
}

async function runTests() {
  console.log('--- Starting IPC Settings, Backup & Mechanics Safety Tests ---')
  const env = createMockIpcEnvironment()

  const anonClient = env.createClient(env.createMockWebContents())
  const adminClient = env.createClient(env.createMockWebContents())
  const mechClient = env.createClient(env.createMockWebContents())

  // Setup admin and mechanic accounts
  await adminClient.invoke('auth:setupAdmin', {
    username: 'owner_test',
    displayName: 'Owner Test',
    password: 'AdminPass123!'
  })
  const mechUser = await adminClient.invoke('auth:createUser', {
    username: 'mech_test',
    displayName: 'Mechanic Test',
    role: 'mechanic',
    password: 'MechPass123!'
  })
  await mechClient.invoke('auth:login', {
    username: 'mech_test',
    password: 'MechPass123!'
  })

  // 1. No session -> settings:updateMultiple, backup:create, mechanics:create all throw Authentication required
  await assert.rejects(
    () => anonClient.invoke('settings:updateMultiple', { station_name: 'Hacked' }),
    /Authentication required/i
  )
  await assert.rejects(
    () => anonClient.invoke('backup:create'),
    /Authentication required/i
  )
  await assert.rejects(
    () => anonClient.invoke('mechanics:create', { name: 'Anon Mech' }),
    /Authentication required/i
  )
  console.log('✓ Test 1 Passed: Unauthenticated IPC calls rejected')

  // 2. Mechanic session -> settings:updateMultiple & backup:create throw Access denied; backup:list & settings:getAuditLogs succeed
  await assert.rejects(
    () => mechClient.invoke('settings:updateMultiple', { station_name: 'Mech Hack' }),
    /Access denied/i
  )
  await assert.rejects(
    () => mechClient.invoke('backup:create'),
    /Access denied/i
  )
  const mechBackups = await mechClient.invoke('backup:list')
  const mechLogs = await mechClient.invoke('settings:getAuditLogs', { limit: -5 })
  assert.ok(Array.isArray(mechBackups), 'backup:list must return an array for non-admin')
  assert.ok(Array.isArray(mechLogs), 'settings:getAuditLogs must return an array for non-admin')
  console.log('✓ Test 2 Passed: Mechanic denied admin writes, allowed backup:list & getAuditLogs')

  // 3. Admin -> invalid appointment_daily_capacity throws; valid '10' succeeds and writes one audit_log row
  await assert.rejects(
    () => adminClient.invoke('settings:updateMultiple', { appointment_daily_capacity: 'abc' }),
    /appointment_daily_capacity/i
  )
  await assert.rejects(
    () => adminClient.invoke('settings:updateMultiple', { unknown_poison_key: '123' }),
    /Unknown setting/i
  )
  const auditCountBefore = dbHelper.queryOne("SELECT COUNT(*) AS cnt FROM audit_log WHERE action = 'update_settings'").cnt
  const updatedSettings = await adminClient.invoke('settings:updateMultiple', { appointment_daily_capacity: '10' })
  assert.strictEqual(updatedSettings.appointment_daily_capacity, '10')
  const auditCountAfter = dbHelper.queryOne("SELECT COUNT(*) AS cnt FROM audit_log WHERE action = 'update_settings'").cnt
  assert.strictEqual(auditCountAfter, auditCountBefore + 1, 'Expected one audit_log row for updateMultiple')
  console.log('✓ Test 3 Passed: Settings validation and audit_log verified')

  // 4. backup:list items have keys { id, fileName, sizeBytes, createdAt } and no filePath
  // Insert a customer before creating backup so we can verify restore state
  dbHelper.runSql(
    "INSERT INTO customers (full_name, phone) VALUES ('Before Backup Customer', '0771112222')"
  )
  const createdBackup = await adminClient.invoke('backup:create')
  assert.ok(createdBackup.id && createdBackup.fileName, 'createBackup should return id and fileName')

  const listed = await adminClient.invoke('backup:list')
  assert.ok(listed.length >= 1, 'backup:list should return at least one backup')
  for (const item of listed) {
    assert.deepStrictEqual(Object.keys(item).sort(), ['createdAt', 'fileName', 'id', 'sizeBytes'])
    assert.strictEqual(item.filePath, undefined, 'backup:list must not expose filePath')
  }
  console.log('✓ Test 4 Passed: backup:list returns metadata only without filePath')

  // 5. backup:restore('..\\etc\\passwd') rejected; failed restore leaves usable DB; backup:restore(validId) returns requiresReauth: true
  await assert.rejects(
    () => adminClient.invoke('backup:restore', '..\\etc\\passwd'),
    /Invalid backup/i
  )

  const corruptFile = path.join(testRootDir, 'corrupt_fake.db')
  fs.writeFileSync(corruptFile, 'not a sqlite database at all')
  await assert.rejects(
    () => adminClient.invoke('backup:restore', corruptFile),
    /Failed to validate backup file/i
  )
  // Verify DB is still usable after failed restore
  const checkCustomer = dbHelper.queryOne("SELECT full_name FROM customers WHERE phone = '0771112222'")
  assert.strictEqual(checkCustomer.full_name, 'Before Backup Customer')

  // Insert another customer after backup, then restore by id
  dbHelper.runSql(
    "INSERT INTO customers (full_name, phone) VALUES ('After Backup Customer', '0779998888')"
  )
  const restoreRes = await adminClient.invoke('backup:restore', createdBackup.id)
  assert.strictEqual(restoreRes.success, true)
  assert.strictEqual(restoreRes.integrityOk, true)
  assert.strictEqual(restoreRes.requiresReauth, true)

  // Sessions should be cleared after restore
  await assert.rejects(
    () => adminClient.invoke('settings:getAll'),
    /Authentication required/i
  )

  // Restored DB should contain pre-backup customer and NOT post-backup customer
  const restoredPre = dbHelper.queryOne("SELECT full_name FROM customers WHERE phone = '0771112222'")
  const restoredPost = dbHelper.queryOne("SELECT full_name FROM customers WHERE phone = '0779998888'")
  assert.strictEqual(restoredPre.full_name, 'Before Backup Customer')
  assert.strictEqual(restoredPost, undefined)
  console.log('✓ Test 5 Passed: Path traversal rejected, failed restore safe, restore by id + reauth verified')

  // 6. Verify unified permissions & mechanicService.assertAssignable
  assert.ok(Array.isArray(MODULE_PERMISSIONS.suppliers), 'suppliers module should exist in shared permissions')
  assert.strictEqual(canAccessModule('inventory_billing', 'suppliers'), true)
  assert.strictEqual(canPerformAction('admin_owner', 'settings.write'), true)
  assert.strictEqual(canPerformAction({ role: 'mechanic' }, 'settings.write'), false)

  const activeMech = mechanicService.create({ name: 'Kamal Perera', availabilityStatus: 'available' }, { callerUserId: mechUser.id })
  const offDutyMech = mechanicService.create({ name: 'Nimal Silva', availabilityStatus: 'off_duty' }, { callerUserId: mechUser.id })
  assert.ok(mechanicService.assertAssignable(activeMech.id))
  assert.throws(() => mechanicService.assertAssignable(offDutyMech.id), /off duty/i)
  console.log('✓ Test 6 Passed: Unified permissions & mechanicService.assertAssignable verified')

  console.log('====================================================')
  console.log('ALL IPC SETTINGS, BACKUP & MECHANICS TESTS PASSED!')
  console.log('====================================================')
}

runTests()
  .catch((err) => {
    console.error('TEST FAILED:', err)
    process.exitCode = 1
  })
  .finally(() => {
    try {
      dbHelper.closeDb()
    } catch (_) {}
    try {
      fs.rmSync(testRootDir, { recursive: true, force: true })
    } catch (_) {}
  })
