const fs = require('fs')
const path = require('path')
const os = require('os')
const assert = require('assert')
const { EventEmitter } = require('events')

const IPC_DIR = path.join(__dirname, '..', 'src', 'main', 'ipc')
const PUBLIC_OR_SESSION_BOOTSTRAP_HANDLERS = new Set([
  'auth:isFirstRun',
  'auth:setupAdmin',
  'auth:login',
  'auth:logout',
  'auth:getCurrentUser',
  'auth:resetPasswordWithRecoveryKey',
  'app:getVersion',
  'app:getUserDataPath',
  'db:health'
])

// 1. Static guard-coverage verification across every src/main/ipc/*.cjs file
console.log('======================================================================')
console.log('--- STARTING STATIC & RUNTIME IPC AUTHORIZATION TESTS (A9) ---')
console.log('======================================================================')

const ipcFiles = fs
  .readdirSync(IPC_DIR)
  .filter((f) => f.endsWith('.cjs') && f !== 'index.cjs' && f !== 'access.cjs')
  .sort()

assert.ok(ipcFiles.length >= 13, `Expected at least 13 IPC modules, found ${ipcFiles.length}`)

let checkedHandlersCount = 0
for (const fileName of ipcFiles) {
  const fullPath = path.join(IPC_DIR, fileName)
  const src = fs.readFileSync(fullPath, 'utf8')

  assert.ok(
    !src.includes('authService.requireRole') && !src.includes('authService.requireAdminCaller'),
    `${fileName} must not call deprecated authService.requireRole / requireAdminCaller`
  )

  const segments = src.split('ipcMain.handle(')
  for (let i = 1; i < segments.length; i++) {
    const body = segments[i]
    const channelMatch = body.match(/^\s*['"]([^'"]+)['"]/)
    assert.ok(channelMatch, `Could not parse channel name in ${fileName} segment #${i}`)
    const channel = channelMatch[1]
    checkedHandlersCount += 1

    if (!PUBLIC_OR_SESSION_BOOTSTRAP_HANDLERS.has(channel)) {
      assert.ok(
        body.includes('authorize(event'),
        `IPC handler "${channel}" in ${fileName} must call authorize(event, ...)`
      )
    }
  }
}
console.log(`✓ Static guard check passed across ${ipcFiles.length} IPC files (${checkedHandlersCount} handlers).`)

// 2. Runtime denial verification across registered IPC modules
async function runRuntimeChecks() {
  const testRootDir = path.join(os.tmpdir(), `omega_ipc_authz_${Date.now()}_${process.pid}`)
  fs.mkdirSync(testRootDir, { recursive: true })
  const testDbPath = path.join(testRootDir, 'test_ipc_authz.db')

  const dbHelper = require('../src/database/db.cjs')
  dbHelper.initDb(testDbPath)

  try {
    const authService = require('../src/main/services/authService.cjs')
    const admin = authService.setupAdmin({
      username: 'ipc_owner',
      password: 'OwnerPassword123!',
      displayName: 'IPC Owner'
    })
    const mech = authService.createUser(
      {
        username: 'ipc_mech',
        password: 'MechPassword123!',
        displayName: 'IPC Mechanic',
        role: 'mechanic'
      },
      { callerUserId: admin.id }
    )
    authService.logout()

    const handlers = new Map()
    const mockIpcMain = {
      handle(channel, listener) {
        handlers.set(channel, listener)
      }
    }

    for (const fileName of ipcFiles) {
      const mod = require(path.join(IPC_DIR, fileName))
      if (typeof mod.register === 'function') {
        mod.register(mockIpcMain)
      }
    }

    const createSender = (id) => {
      const ee = new EventEmitter()
      ee.id = id
      ee.isDestroyed = () => false
      return ee
    }

    const unauthEvent = { sender: createSender(901) }
    const mechEvent = { sender: createSender(902) }
    const adminEvent = { sender: createSender(903) }

    await handlers.get('auth:login')(mechEvent, { username: 'ipc_mech', password: 'MechPassword123!' })
    await handlers.get('auth:login')(adminEvent, { username: 'ipc_owner', password: 'OwnerPassword123!' })

    const expectReject = async (channel, event, arg, expectedRegex) => {
      const handler = handlers.get(channel)
      assert.ok(handler, `Handler "${channel}" must be registered`)
      let failed = false
      try {
        await handler(event, arg)
      } catch (err) {
        failed = expectedRegex.test(err.message)
        if (!failed) {
          throw new Error(`Channel "${channel}" threw unexpected error: ${err.message}`)
        }
      }
      assert.strictEqual(failed, true, `Channel "${channel}" should have rejected caller`)
    }

    // Unauthenticated caller must be denied on every business channel
    const protectedSampleChannels = [
      ['customers:list', {}],
      ['vehicles:list', {}],
      ['appointments:list', {}],
      ['appointments:create', {}],
      ['mechanics:list', undefined],
      ['jobs:list', {}],
      ['inventory:list', {}],
      ['invoices:list', {}],
      ['invoices:generateFromJob', { jobId: 1 }],
      ['payments:listByInvoice', 1],
      ['expenses:list', {}],
      ['reports:dailySummary', undefined],
      ['backup:create', undefined],
      ['backup:getStatus', undefined],
      ['security:getStatus', undefined],
      ['security:revealRecoveryKey', {}],
      ['settings:updateMultiple', {}]
    ]

    for (const [channel, arg] of protectedSampleChannels) {
      await expectReject(channel, unauthEvent, arg, /Authentication required/i)
    }
    assert.strictEqual(await handlers.get('auth:getCurrentUser')(unauthEvent), null)
    console.log(`✓ Unauthenticated denial passed across ${protectedSampleChannels.length} channels.`)

    // Mechanic session must be denied on admin/billing/front-desk restricted channels
    const mechDeniedChannels = [
      ['settings:updateMultiple', { station_name: 'Hacked' }],
      ['backup:create', undefined],
      ['backup:setAutoConfig', {}],
      ['security:getStatus', undefined],
      ['security:verifyAuditLog', undefined],
      ['invoices:generateFromJob', { jobId: 1 }],
      ['appointments:create', {}],
      ['reports:dailySummary', undefined],
      ['expenses:create', {}],
      ['inventory:createItem', {}]
    ]

    for (const [channel, arg] of mechDeniedChannels) {
      await expectReject(channel, mechEvent, arg, /Access denied/i)
    }
    console.log(`✓ Mechanic role denial passed across ${mechDeniedChannels.length} restricted channels.`)

    // Admin session succeeds on protected read/config endpoints
    const settingsMap = await handlers.get('settings:getAll')(adminEvent)
    assert.ok(settingsMap && typeof settingsMap === 'object')
    const report = await handlers.get('reports:dailySummary')(adminEvent, '2026-12-06')
    assert.ok(report && typeof report.netProfit === 'number')
    console.log('✓ Admin session authorized on protected endpoints.')
    console.log('======================================================================')
    console.log('ALL IPC AUTHORIZATION TESTS PASSED!')
    console.log('======================================================================')
  } finally {
    try {
      dbHelper.closeDb()
      fs.rmSync(testRootDir, { recursive: true, force: true })
    } catch (_) {}
  }
}

runRuntimeChecks().catch((err) => {
  console.error('IPC AUTHORIZATION TEST FAILED:', err)
  process.exit(1)
})
