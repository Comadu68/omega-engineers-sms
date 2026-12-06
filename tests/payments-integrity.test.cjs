const path = require('path')
const fs = require('fs')
const os = require('os')
const assert = require('assert')
const { EventEmitter } = require('events')
const Module = require('module')

// Ensure native better-sqlite3 can be resolved when running in environments without local node_modules
const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local')
const fallbackNodeModules = path.join(
  localAppData,
  'Programs',
  'Omega Engineers Service Station',
  'resources',
  'app.asar.unpacked',
  'node_modules'
)
if (fs.existsSync(fallbackNodeModules)) {
  process.env.NODE_PATH = process.env.NODE_PATH
    ? `${process.env.NODE_PATH}${path.delimiter}${fallbackNodeModules}`
    : fallbackNodeModules
  Module._initPaths()
}

const testRootDir = path.join(os.tmpdir(), `omega_payments_integrity_${Date.now()}_${process.pid}`)
fs.mkdirSync(testRootDir, { recursive: true })
const testDbPath = path.join(testRootDir, 'test_payments_integrity.db')

const dbHelper = require('../src/database/db.cjs')
dbHelper.initDb(testDbPath)

const authService = require('../src/main/services/authService.cjs')
const customerService = require('../src/main/services/customerService.cjs')
const vehicleService = require('../src/main/services/vehicleService.cjs')
const jobService = require('../src/main/services/jobService.cjs')
const inventoryService = require('../src/main/services/inventoryService.cjs')
const invoiceService = require('../src/main/services/invoiceService.cjs')
const paymentService = require('../src/main/services/paymentService.cjs')

const authIpc = require('../src/main/ipc/auth.ipc.cjs')
const customersIpc = require('../src/main/ipc/customers.ipc.cjs')
const vehiclesIpc = require('../src/main/ipc/vehicles.ipc.cjs')
const jobsIpc = require('../src/main/ipc/jobs.ipc.cjs')
const invoicesIpc = require('../src/main/ipc/invoices.ipc.cjs')
const paymentsIpc = require('../src/main/ipc/payments.ipc.cjs')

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

  function createPreloadClient(webContents) {
    let exposedApi = null
    const mockElectron = {
      contextBridge: {
        exposeInMainWorld(apiKey, apiObj) {
          if (apiKey === 'omega') exposedApi = apiObj
        }
      },
      ipcRenderer: {
        async invoke(channel, ...args) {
          const handler = handlers.get(channel)
          if (!handler) throw new Error(`No IPC handler registered for channel: ${channel}`)
          return await handler({ sender: webContents }, ...args)
        }
      }
    }

    const preloadPath = path.join(__dirname, '..', 'src', 'preload', 'preload.cjs')
    const preloadSource = fs.readFileSync(preloadPath, 'utf8')
    const preloadFn = new Function('require', preloadSource)
    preloadFn((modName) => {
      if (modName === 'electron') return mockElectron
      return require(modName)
    })

    return {
      webContents,
      omega: exposedApi,
      invokeRaw: async (channel, payload) => {
        const handler = handlers.get(channel)
        if (!handler) throw new Error(`No IPC handler registered for channel: ${channel}`)
        return await handler({ sender: webContents }, payload)
      }
    }
  }

  authIpc.register(mockIpcMain)
  customersIpc.register(mockIpcMain)
  vehiclesIpc.register(mockIpcMain)
  jobsIpc.register(mockIpcMain)
  invoicesIpc.register(mockIpcMain)
  paymentsIpc.register(mockIpcMain)

  return {
    createMockWebContents,
    createPreloadClient
  }
}

async function expectReject(fn, expectedSubstring, message) {
  let caught = null
  try {
    await fn()
  } catch (err) {
    caught = err
  }
  assert.ok(caught, `${message} (expected error, but resolved)`)
  if (expectedSubstring) {
    assert.ok(
      caught.message.toLowerCase().includes(expectedSubstring.toLowerCase()),
      `${message} (expected "${expectedSubstring}", got "${caught.message}")`
    )
  }
}

async function runTests() {
  console.log('======================================================================')
  console.log('--- STARTING PAYMENTS INTEGRITY, INVOICE VOID & IPC GUARD TESTS ---')
  console.log('======================================================================')

  try {
    const admin = authService.setupAdmin({
      username: 'owner_prabodha',
      password: 'AdminPassword123!',
      displayName: 'Station Owner'
    })
    const billingUser = authService.createUser(
      {
        username: 'billing_nimal',
        password: 'BillPassword123!',
        displayName: 'Nimal Billing',
        role: 'inventory_billing'
      },
      { callerUserId: admin.id }
    )
    const mechanicUser = authService.createUser(
      {
        username: 'mech_kasun',
        password: 'MechPassword123!',
        displayName: 'Kasun Mechanic',
        role: 'mechanic'
      },
      { callerUserId: admin.id }
    )
    const receptionistUser = authService.createUser(
      {
        username: 'rec_amal',
        password: 'RecPassword123!',
        displayName: 'Amal Reception',
        role: 'receptionist_service_advisor'
      },
      { callerUserId: admin.id }
    )

    const customer = customerService.create({
      fullName: 'Ruwan Fernando',
      phone: '077 555 1234',
      address: 'Colombo 05'
    })
    const vehicle = vehicleService.create({
      customerId: customer.id,
      registrationNo: 'WP CAE-4455',
      make: 'Toyota',
      model: 'Premio',
      year: 2018,
      mileage: 60000
    })
    const partItem = inventoryService.createItem({
      sku: 'BRAKE-PAD-01',
      name: 'Front Brake Pad Set',
      category: 'Brakes',
      minimumStockLevel: 2,
      currentSellingPrice: 40000,
      initialBatch: { qty: 10, unitCost: 25000 }
    })

    // -----------------------------------------------------------------------
    // Test 1: Invoicing a pending job throws 'Complete the Job Card'
    // -----------------------------------------------------------------------
    console.log('\n[Test 1] Rejecting invoice generation for pending / incomplete jobs...')
    const job1 = jobService.create({
      customerId: customer.id,
      vehicleId: vehicle.id,
      complaint: 'Full Service & Brake Overhaul',
      userId: admin.id
    })
    jobService.addTask(job1.id, { description: 'Full Service Labour', serviceCharge: 60000 })
    const cancelTaskJob1 = jobService.addTask(job1.id, {
      description: 'Cancelled Polishing Task',
      serviceCharge: 15000
    })
    const cancelledTaskRow = cancelTaskJob1.tasks.find((t) => t.description === 'Cancelled Polishing Task')
    jobService.updateTask(cancelledTaskRow.id, { status: 'cancelled' })
    jobService.addPart(job1.id, { inventoryItemId: partItem.id, qty: 1, userId: admin.id })

    assert.throws(
      () => invoiceService.generateFromJob(job1.id, { discount: 0, userId: admin.id }),
      /Complete the Job Card/i,
      'Invoicing a pending job must be refused'
    )

    jobService.updateStatus(job1.id, 'in_progress')
    assert.throws(
      () => invoiceService.generateFromJob(job1.id, { discount: 0, userId: admin.id }),
      /Complete the Job Card/i,
      'Invoicing an in_progress job must be refused'
    )
    console.log('✓ Test 1 Passed')

    // -----------------------------------------------------------------------
    // Test 2: Completed job excludes cancelled tasks & stays completed
    // -----------------------------------------------------------------------
    console.log('\n[Test 2] Completed job excludes cancelled tasks and writes generate_invoice audit...')
    jobService.updateStatus(job1.id, 'completed')
    const inv1 = invoiceService.generateFromJob(job1.id, { discount: 0, userId: admin.id })

    // Expected total: 60,000 service + 40,000 part = 100,000 (15,000 cancelled task excluded)
    assert.strictEqual(inv1.subtotal, 100000, 'Cancelled task must not be included in subtotal')
    assert.strictEqual(inv1.total, 100000, 'Total must exclude cancelled task')
    assert.ok(
      !inv1.items.some((item) => item.description === 'Cancelled Polishing Task'),
      'Cancelled task must not appear in invoice items'
    )
    assert.strictEqual(jobService.get(job1.id).status, 'completed', 'Job status must remain completed')

    const genAudit = dbHelper.queryOne(
      "SELECT user_id, action, entity_type, entity_id FROM audit_log WHERE action = 'generate_invoice' AND entity_id = ?",
      [String(inv1.id)]
    )
    assert.ok(genAudit, 'generate_invoice audit row must be written')
    assert.strictEqual(genAudit.user_id, admin.id)
    console.log('✓ Test 2 Passed')

    // -----------------------------------------------------------------------
    // Test 3: Partial payment, overpayment block, exact final payment, coercion
    // -----------------------------------------------------------------------
    console.log('\n[Test 3] Testing installment payments, overpayment block, and string coercion...')
    assert.throws(
      () => paymentService.record({ invoiceId: inv1.id, amount: '500abc', userId: billingUser.id }),
      /positive payment amount/i,
      'Malformed garbage numeric strings like "500abc" must be rejected'
    )

    const p1 = paymentService.record({
      invoiceId: inv1.id,
      amount: 40000,
      paymentMethod: 12345, // non-string coerces safely to Cash
      referenceNo: null,
      notes: { unexpected: true },
      userId: billingUser.id
    })
    assert.strictEqual(p1.paymentStatus, 'partially_paid')
    assert.strictEqual(p1.balance, 60000)

    const p1Row = dbHelper.queryOne('SELECT payment_method FROM payments WHERE id = ?', [p1.paymentId])
    assert.strictEqual(p1Row.payment_method, 'Cash', 'Non-string paymentMethod must coerce to Cash')

    assert.throws(
      () => paymentService.record({ invoiceId: inv1.id, amount: 70000, userId: billingUser.id }),
      /exceeds the outstanding balance/i,
      'Payment exceeding remaining balance must be rejected'
    )

    const p2 = paymentService.record({
      invoiceId: inv1.id,
      amount: 60000,
      paymentMethod: 'Card',
      referenceNo: 'REF-1002',
      userId: billingUser.id
    })
    assert.strictEqual(p2.paymentStatus, 'paid')
    assert.strictEqual(p2.balance, 0)

    const payAuditCount = dbHelper.queryOne(
      "SELECT COUNT(*) AS c FROM audit_log WHERE action = 'record_payment' AND entity_id = ?",
      [String(inv1.id)]
    ).c
    assert.strictEqual(payAuditCount, 2, 'Two record_payment audit rows should exist')
    console.log('✓ Test 3 Passed')

    // -----------------------------------------------------------------------
    // Test 4 & Test 5: Void validation, audit row, and blocking pay on void
    // -----------------------------------------------------------------------
    console.log('\n[Test 4 & 5] Testing invoice void rules, audit logging, and void payment block...')
    assert.strictEqual(invoiceService.cancel, undefined, 'Legacy cancel() must be removed from invoiceService')

    assert.throws(
      () => invoiceService.voidInvoice(inv1.id, { reason: 'Customer changed mind', userId: admin.id }),
      /recorded payments/i,
      'Voiding an invoice with recorded payments must be rejected'
    )

    // Create a second completed job and unpaid invoice to test voiding
    const job2 = jobService.create({
      customerId: customer.id,
      vehicleId: vehicle.id,
      complaint: 'Wheel alignment check',
      userId: admin.id
    })
    jobService.addTask(job2.id, { description: 'Wheel Alignment', serviceCharge: 8500 })
    jobService.updateStatus(job2.id, 'completed')
    const inv2 = invoiceService.generateFromJob(job2.id, { discount: 0, userId: admin.id })

    assert.throws(
      () => invoiceService.voidInvoice(inv2.id, { reason: 'bad', userId: admin.id }),
      /at least 5 characters/i,
      'Void reason under 5 chars must be rejected'
    )

    const voidedInv2 = invoiceService.voidInvoice(inv2.id, {
      reason: 'Incorrect job task pricing before issuance',
      userId: admin.id
    })
    assert.strictEqual(voidedInv2.paymentStatus, 'void')

    const voidAudit = dbHelper.queryOne(
      "SELECT user_id, action, details_json FROM audit_log WHERE action = 'void_invoice' AND entity_id = ?",
      [String(inv2.id)]
    )
    assert.ok(voidAudit, 'void_invoice audit row must exist')
    assert.strictEqual(voidAudit.user_id, admin.id)

    assert.throws(
      () => paymentService.record({ invoiceId: inv2.id, amount: 1000, userId: billingUser.id }),
      /void invoice/i,
      'Recording payment against a void invoice must be rejected'
    )
    console.log('✓ Test 4 & 5 Passed')

    // -----------------------------------------------------------------------
    // Test 6: IPC-level guards and server-side caller.id attribution
    // -----------------------------------------------------------------------
    console.log('\n[Test 6] Testing IPC-level session & role guards across owned modules...')
    const ipcEnv = createMockIpcEnvironment()

    const unauthClient = ipcEnv.createPreloadClient(ipcEnv.createMockWebContents())
    const adminClient = ipcEnv.createPreloadClient(ipcEnv.createMockWebContents())
    const billingClient = ipcEnv.createPreloadClient(ipcEnv.createMockWebContents())
    const mechClient = ipcEnv.createPreloadClient(ipcEnv.createMockWebContents())
    const recClient = ipcEnv.createPreloadClient(ipcEnv.createMockWebContents())

    // 6a. Unauthenticated requests rejected
    await expectReject(
      () => unauthClient.omega.invoices.voidInvoice(inv2.id, 'Unauthorized void attempt'),
      'authentication required',
      'No session must fail on invoices:void'
    )
    await expectReject(
      () => unauthClient.omega.customers.list(),
      'authentication required',
      'No session must fail on customers:list'
    )
    await expectReject(
      () => unauthClient.omega.payments.record({ invoiceId: inv1.id, amount: 100 }),
      'authentication required',
      'No session must fail on payments:record'
    )

    // Login each client cleanly
    await adminClient.omega.auth.login({ username: 'owner_prabodha', password: 'AdminPassword123!' })
    await billingClient.omega.auth.login({ username: 'billing_nimal', password: 'BillPassword123!' })
    await mechClient.omega.auth.login({ username: 'mech_kasun', password: 'MechPassword123!' })
    await recClient.omega.auth.login({ username: 'rec_amal', password: 'RecPassword123!' })

    // 6b. Billing role restrictions + server-side userId attribution
    await expectReject(
      () => billingClient.omega.invoices.voidInvoice(inv2.id, 'Billing should not void invoices'),
      'access denied',
      'Billing role must be denied invoices:void'
    )
    await expectReject(
      () => billingClient.omega.customers.create({ fullName: 'Blocked Cust', phone: '077 111 2222' }),
      'access denied',
      'Billing role must be view-only on customers'
    )
    await expectReject(
      () => billingClient.omega.jobs.addTask(job1.id, { description: 'Billing task', serviceCharge: 100 }),
      'access denied',
      'Billing role must be read-only on jobs'
    )

    // 6c. Mechanic role restrictions
    await expectReject(
      () => mechClient.omega.jobs.create({ customerId: customer.id, vehicleId: vehicle.id, complaint: 'Unauthorized job' }),
      'access denied',
      'Mechanic must be denied jobs:create'
    )
    await expectReject(
      () => mechClient.omega.jobs.updateStatus(job1.id, 'cancelled', 'Mechanic cancel'),
      'access denied',
      'Mechanic must be denied cancelling a job card'
    )
    await expectReject(
      () => mechClient.omega.invoices.generateFromJob(job1.id, { discount: 0 }),
      'access denied',
      'Mechanic must be denied invoices:generateFromJob'
    )

    // 6d. Receptionist restrictions & forged userId override check
    await expectReject(
      () => recClient.omega.customers.remove(customer.id),
      'access denied',
      'Receptionist must be denied customers:remove'
    )
    const ipcCreatedJob = await recClient.omega.jobs.create({
      customerId: customer.id,
      vehicleId: vehicle.id,
      complaint: 'IPC Created Job',
      userId: admin.id // Attempt to forge admin ID in payload
    })
    const createdJobRow = dbHelper.queryOne('SELECT created_by FROM job_cards WHERE id = ?', [ipcCreatedJob.id])
    assert.strictEqual(
      createdJobRow.created_by,
      receptionistUser.id,
      'jobs:create must overwrite forged client userId with caller.id'
    )

    // Mechanic can add task to active job and Billing can record payment with forged userId overwritten
    await mechClient.omega.jobs.addTask(ipcCreatedJob.id, {
      description: 'Engine Tune-Up',
      serviceCharge: 12000
    })
    await recClient.omega.jobs.updateStatus(ipcCreatedJob.id, 'completed')

    const inv3 = await billingClient.omega.invoices.generateFromJob(ipcCreatedJob.id, {
      discount: 0,
      userId: admin.id // forged
    })
    const inv3Row = dbHelper.queryOne('SELECT created_by FROM invoices WHERE id = ?', [inv3.id])
    assert.strictEqual(
      inv3Row.created_by,
      billingUser.id,
      'invoices:generateFromJob must overwrite forged userId with billing caller.id'
    )

    const ipcPay = await billingClient.omega.payments.record({
      invoiceId: inv3.id,
      amount: 5000,
      paymentMethod: 'Cash',
      userId: admin.id // forged
    })
    const payRow = dbHelper.queryOne('SELECT recorded_by FROM payments WHERE id = ?', [ipcPay.paymentId])
    assert.strictEqual(
      payRow.recorded_by,
      billingUser.id,
      'payments:record must overwrite forged userId with billing caller.id'
    )

    // 6d-2. Split tender sequential payments (3,000 Cash + 4,000 Card closes 7,000 balance) & search with limit
    const split1 = await billingClient.omega.payments.record({
      invoiceId: inv3.id,
      amount: 3000,
      paymentMethod: 'Cash'
    })
    assert.strictEqual(split1.paymentStatus, 'partially_paid')
    assert.strictEqual(split1.balance, 4000)

    const split2 = await billingClient.omega.payments.record({
      invoiceId: inv3.id,
      amount: 4000,
      paymentMethod: 'Credit / Debit Card',
      referenceNo: 'POS-8821'
    })
    assert.strictEqual(split2.paymentStatus, 'paid')
    assert.strictEqual(split2.balance, 0)

    const custSearchRes = await recClient.omega.customers.list({ search: 'CAE-4455', limit: 20 })
    assert.strictEqual(custSearchRes.length, 1, 'customers:list with registration search & limit must find matching customer')
    const vehSearchRes = await recClient.omega.vehicles.list({ customerId: customer.id, search: 'CAE-4455' })
    assert.strictEqual(vehSearchRes.length, 1, 'vehicles:list with customerId & search must filter vehicles')

    // 6e. Admin can void an unpaid invoice over IPC
    const job4 = await recClient.omega.jobs.create({
      customerId: customer.id,
      vehicleId: vehicle.id,
      complaint: 'To be voided via IPC'
    })
    await mechClient.omega.jobs.addTask(job4.id, { description: 'Quick Check', serviceCharge: 2000 })
    await recClient.omega.jobs.updateStatus(job4.id, 'completed')
    const inv4 = await billingClient.omega.invoices.generateFromJob(job4.id, { discount: 0 })

    const voidRes = await adminClient.omega.invoices.voidInvoice(inv4.id, 'Admin voided test invoice via IPC')
    assert.strictEqual(voidRes.paymentStatus, 'void')
    const inv4Audit = dbHelper.queryOne(
      "SELECT user_id FROM audit_log WHERE action = 'void_invoice' AND entity_id = ?",
      [String(inv4.id)]
    )
    assert.strictEqual(inv4Audit.user_id, admin.id)

    console.log('✓ Test 6 Passed')
    console.log('\n======================================================================')
    console.log('ALL PAYMENTS INTEGRITY, INVOICE VOID & IPC GUARD TESTS PASSED!')
    console.log('======================================================================')
  } finally {
    dbHelper.closeDb()
    fs.rmSync(testRootDir, { recursive: true, force: true })
  }
}

runTests().catch((err) => {
  console.error('\n❌ PAYMENTS INTEGRITY TEST SUITE FAILED:', err)
  process.exit(1)
})
