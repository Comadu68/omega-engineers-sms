const path = require('path')
const dbHelper = require('../src/database/db.cjs')

// Target the AppData DB if it exists, otherwise local db (allow test override via OMEGA_BRIDGE_DB_PATH)
const appDataDb = path.join(process.env.APPDATA || '', 'omega-engineers-service-station', 'data', 'omega_service_station.db')
const localDb = path.join(__dirname, '..', '.local_data', 'data', 'omega_service_station.db')
const targetDb = process.env.OMEGA_BRIDGE_DB_PATH || (require('fs').existsSync(appDataDb) ? appDataDb : localDb)

dbHelper.initDb(targetDb)

const authService = require('../src/main/services/authService.cjs')
const customerService = require('../src/main/services/customerService.cjs')
const vehicleService = require('../src/main/services/vehicleService.cjs')
const mechanicService = require('../src/main/services/mechanicService.cjs')
const appointmentService = require('../src/main/services/appointmentService.cjs')
const inventoryService = require('../src/main/services/inventoryService.cjs')
const jobService = require('../src/main/services/jobService.cjs')
const invoiceService = require('../src/main/services/invoiceService.cjs')
const paymentService = require('../src/main/services/paymentService.cjs')
const expenseService = require('../src/main/services/expenseService.cjs')
const reportService = require('../src/main/services/reportService.cjs')
const settingsService = require('../src/main/services/settingsService.cjs')
const backupService = require('../src/main/services/backupService.cjs')

// Mirror RBAC role matrices and caller guards from src/main/ipc/*.cjs
const APPOINTMENT_READ_ROLES = ['admin_owner', 'receptionist_service_advisor', 'mechanic']
const APPOINTMENT_WRITE_ROLES = ['admin_owner', 'receptionist_service_advisor']
const INVENTORY_READ_ROLES = ['admin_owner', 'inventory_billing', 'mechanic', 'receptionist_service_advisor']
const INVENTORY_WRITE_ROLES = ['admin_owner', 'inventory_billing']
const EXPENSE_ROLES = ['admin_owner', 'inventory_billing']

let activeSessionUser = null

const requireBridgeCaller = (caller) => {
  if (!caller || !caller.id) {
    throw new Error('Access denied: Authentication required.')
  }
  return caller
}

const requireBridgeRole = (roles, caller) => {
  requireBridgeCaller(caller)
  return authService.requireRole(roles, caller)
}

const requireBridgeAdmin = (caller) => {
  requireBridgeCaller(caller)
  return authService.requireAdminCaller(caller)
}

async function handleIpc(channel, args) {
  const caller = activeSessionUser ? { id: activeSessionUser.id, callerUserId: activeSessionUser.id, role: activeSessionUser.role } : null

  switch (channel) {
    // App & Health
    case 'app:getVersion':
      return '1.0.0'
    case 'app:getUserDataPath':
      return path.dirname(targetDb)
    case 'db:health':
      return { ok: true, dbPath: targetDb }

    // Auth (parity with src/main/ipc/auth.ipc.cjs)
    case 'auth:isFirstRun':
      return authService.isFirstRun()
    case 'auth:setupAdmin': {
      const user = authService.setupAdmin(args)
      activeSessionUser = user
      return user
    }
    case 'auth:login': {
      const user = authService.login(args)
      activeSessionUser = user
      return user
    }
    case 'auth:logout':
      if (activeSessionUser && activeSessionUser.id) {
        authService.recordLogoutAudit(activeSessionUser.id)
      }
      activeSessionUser = null
      authService.logout()
      return { success: true }
    case 'auth:getCurrentUser':
      // Return active bridge session user or null when unauthenticated (non-throwing, matching auth.ipc.cjs)
      return activeSessionUser || null
    case 'auth:getUsers':
      requireBridgeAdmin(caller)
      return authService.getUsers(caller)
    case 'auth:createUser':
      requireBridgeAdmin(caller)
      return authService.createUser(args, caller)
    case 'auth:updateUser':
      requireBridgeAdmin(caller)
      return authService.updateUser(args.id, args.data, caller)
    case 'auth:changePassword': {
      requireBridgeCaller(caller)
      const { id, newPassword, currentPassword } = args || {}
      return authService.changePassword(id, newPassword, {
        callerUserId: caller.id,
        currentPassword
      })
    }

    // Customers
    case 'customers:list':
      return customerService.list(args || {})
    case 'customers:get':
      return customerService.get(args)
    case 'customers:create':
      return customerService.create(args)
    case 'customers:update':
      return customerService.update(args.id, args.data)
    case 'customers:remove':
      return customerService.remove(args)
    case 'customers:findDuplicates':
      return customerService.findDuplicates(args.phone, args.excludeId)

    // Vehicles
    case 'vehicles:list':
      return vehicleService.list(args || {})
    case 'vehicles:get':
      return vehicleService.get(args)
    case 'vehicles:create':
      return vehicleService.create(args)
    case 'vehicles:update':
      return vehicleService.update(args.id, args.data)
    case 'vehicles:remove':
      return vehicleService.remove(args)

    // Appointments (RBAC parity with src/main/ipc/appointments.ipc.cjs)
    case 'appointments:list':
      requireBridgeRole(APPOINTMENT_READ_ROLES, caller)
      return appointmentService.list(args || {})
    case 'appointments:get':
      requireBridgeRole(APPOINTMENT_READ_ROLES, caller)
      return appointmentService.get(args)
    case 'appointments:getMonthlyAvailability':
      requireBridgeRole(APPOINTMENT_READ_ROLES, caller)
      return appointmentService.getMonthlyAvailability(args.year, args.month)
    case 'appointments:checkAvailability':
      requireBridgeRole(APPOINTMENT_READ_ROLES, caller)
      return appointmentService.checkAvailability(args)
    case 'appointments:create':
      requireBridgeRole(APPOINTMENT_WRITE_ROLES, caller)
      return appointmentService.create({ ...args, userId: caller?.id })
    case 'appointments:updateStatus':
      requireBridgeRole(APPOINTMENT_WRITE_ROLES, caller)
      return appointmentService.updateStatus(args.id, args.status)

    // Mechanics
    case 'mechanics:list':
      return mechanicService.list()
    case 'mechanics:get':
      return mechanicService.get(args)
    case 'mechanics:create':
      return mechanicService.create(args)
    case 'mechanics:update':
      return mechanicService.update(args.id, args.data)
    case 'mechanics:updateStatus':
      return mechanicService.updateStatus(args.id, args.status)

    // Jobs
    case 'jobs:list':
      return jobService.list(args || {})
    case 'jobs:get':
      return jobService.get(args)
    case 'jobs:create':
      return jobService.create({ ...args, userId: caller?.id })
    case 'jobs:updateStatus':
      return jobService.updateStatus(args.id, args.status, args.cancellationReason)
    case 'jobs:assignMechanic':
      return jobService.assignMechanic(args.jobId, args.mechanicId, caller?.id)
    case 'jobs:addTask':
      return jobService.addTask(args.jobId, args.taskData)
    case 'jobs:updateTask':
      return jobService.updateTask(args.taskId, args.taskData)
    case 'jobs:deleteTask':
      return jobService.deleteTask(args)
    case 'jobs:addPart':
      return jobService.addPart(args.jobId, { ...args.partData, userId: caller?.id })
    case 'jobs:removePart':
      return jobService.removePart(args)

    // Inventory (RBAC & supplier/GRN parity with src/main/ipc/inventory.ipc.cjs)
    case 'inventory:list':
      requireBridgeRole(INVENTORY_READ_ROLES, caller)
      return inventoryService.list(args || {})
    case 'inventory:get':
      requireBridgeRole(INVENTORY_READ_ROLES, caller)
      return inventoryService.get(args)
    case 'inventory:createItem':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.createItem(args)
    case 'inventory:updateItem':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.updateItem(args.id, args.data)
    case 'inventory:receiveBatch':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.receiveBatch(args)
    case 'inventory:getSummary':
      requireBridgeRole(INVENTORY_READ_ROLES, caller)
      return inventoryService.getSummary()
    case 'inventory:getSuppliers':
      requireBridgeRole(INVENTORY_READ_ROLES, caller)
      return inventoryService.getSuppliers(args)
    case 'inventory:createSupplier':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.createSupplier(args)
    case 'inventory:updateSupplier':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.updateSupplier(args.id, args.data)
    case 'inventory:deactivateSupplier':
      requireBridgeRole(INVENTORY_WRITE_ROLES, caller)
      return inventoryService.deactivateSupplier(args.id, args.isActive)
    case 'inventory:getPurchaseBatches':
      requireBridgeRole(INVENTORY_READ_ROLES, caller)
      return inventoryService.getPurchaseBatches(args || {})

    // Invoices
    case 'invoices:list':
      return invoiceService.list(args || {})
    case 'invoices:get':
      return invoiceService.get(args)
    case 'invoices:getByJob':
      return invoiceService.getByJob(args)
    case 'invoices:generateFromJob':
      return invoiceService.generateFromJob(args.jobId, { ...args.options, userId: caller?.id })
    case 'invoices:cancel':
      return invoiceService.cancel(args)

    // Payments
    case 'payments:record':
      return paymentService.record({ ...args, userId: caller?.id })
    case 'payments:listByInvoice':
      return paymentService.listByInvoice(args)

    // Expenses (RBAC parity with src/main/ipc/expenses.ipc.cjs)
    case 'expenses:list':
      requireBridgeRole(EXPENSE_ROLES, caller)
      return expenseService.list(args || {})
    case 'expenses:create':
      requireBridgeRole(EXPENSE_ROLES, caller)
      return expenseService.create({ ...args, userId: caller?.id })
    case 'expenses:remove':
      requireBridgeRole(EXPENSE_ROLES, caller)
      return expenseService.remove(args)
    case 'expenses:getCategories':
      requireBridgeRole(EXPENSE_ROLES, caller)
      return expenseService.getCategories()

    // Reports (admin-only RBAC & exact method names matching reportService.cjs)
    case 'reports:dailySummary':
      requireBridgeAdmin(caller)
      return reportService.dailySummary(args)
    case 'reports:jobCards':
      requireBridgeAdmin(caller)
      return reportService.jobCardsReport(args || {})
    case 'reports:sales':
      requireBridgeAdmin(caller)
      return reportService.salesReport(args || {})
    case 'reports:inventory':
      requireBridgeAdmin(caller)
      return reportService.inventoryReport()
    case 'reports:mechanicPerformance':
      requireBridgeAdmin(caller)
      return reportService.mechanicPerformanceReport(args || {})

    // Backup (admin-only RBAC parity with src/main/ipc/backup.ipc.cjs)
    case 'backup:create':
      requireBridgeAdmin(caller)
      return backupService.createBackup()
    case 'backup:list':
      return backupService.listBackups()
    case 'backup:restore':
      requireBridgeAdmin(caller)
      return backupService.restoreBackup(args)
    case 'backup:openFolder':
      requireBridgeAdmin(caller)
      return { success: true }
    case 'backup:selectFile':
      requireBridgeAdmin(caller)
      return null

    // Settings (exact method names matching settingsService.cjs)
    case 'settings:getAll':
      return settingsService.getAll()
    case 'settings:get':
      return settingsService.get(args)
    case 'settings:update':
      return settingsService.update(args.key, args.value)
    case 'settings:updateMultiple':
      return settingsService.updateMultiple(args)
    case 'settings:getAuditLogs':
      return settingsService.getAuditLogs(args || {})

    default:
      throw new Error(`Unknown IPC channel: ${channel}`)
  }
}

module.exports = { handleIpc }
