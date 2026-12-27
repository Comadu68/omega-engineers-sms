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
const storageInspector = require('../src/main/services/storageInspector.cjs')
const keyManager = require('../src/main/services/keyManager.cjs')
const auditUtils = require('../src/main/utils/auditUtils.cjs')
const { R, ALL, FRONT_DESK, BILLING } = require('../src/main/utils/ipcAuthorize.cjs')

// Mirror RBAC role matrices and caller guards from src/main/ipc/*.cjs
const APPOINTMENT_READ_ROLES = [R.ADMIN, R.RECEPTIONIST, R.MECHANIC]
const APPOINTMENT_WRITE_ROLES = FRONT_DESK
const WORKSHOP_ROLES = [R.ADMIN, R.RECEPTIONIST, R.MECHANIC]
const INVENTORY_READ_ROLES = ALL
const INVENTORY_WRITE_ROLES = BILLING
const EXPENSE_ROLES = BILLING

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
      return activeSessionUser ? { ...activeSessionUser, locked: Boolean(activeSessionUser.locked) } : null
    case 'auth:lockSession':
      requireBridgeCaller(caller)
      activeSessionUser = { ...activeSessionUser, locked: true }
      return { locked: true }
    case 'auth:unlockSession': {
      requireBridgeCaller(caller)
      const verified = authService.verifyUserPassword(caller.id, args?.password, { purpose: 'unlock' })
      activeSessionUser = { ...verified, locked: false }
      return { success: true, user: activeSessionUser }
    }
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
    case 'auth:resetPasswordWithRecoveryKey':
      activeSessionUser = null
      return authService.resetPasswordWithRecoveryKey(args)

    // Customers (RBAC parity with src/main/ipc/customers.ipc.cjs)
    case 'customers:list':
      requireBridgeRole(ALL, caller)
      return customerService.list(args || {})
    case 'customers:get':
      requireBridgeRole(ALL, caller)
      return customerService.get(args)
    case 'customers:create':
      requireBridgeRole(FRONT_DESK, caller)
      return customerService.create(args)
    case 'customers:update':
      requireBridgeRole(FRONT_DESK, caller)
      return customerService.update(args.id, args.data)
    case 'customers:remove':
      requireBridgeAdmin(caller)
      return customerService.remove(args)
    case 'customers:findDuplicates':
      requireBridgeRole(ALL, caller)
      return customerService.findDuplicates(args.phone, args.excludeId)

    // Vehicles (RBAC parity with src/main/ipc/vehicles.ipc.cjs)
    case 'vehicles:list':
      requireBridgeRole(ALL, caller)
      return vehicleService.list(args || {})
    case 'vehicles:get':
      requireBridgeRole(ALL, caller)
      return vehicleService.get(args)
    case 'vehicles:create':
      requireBridgeRole(FRONT_DESK, caller)
      return vehicleService.create(args)
    case 'vehicles:update':
      requireBridgeRole(FRONT_DESK, caller)
      return vehicleService.update(args.id, args.data)
    case 'vehicles:remove':
      requireBridgeAdmin(caller)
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

    // Jobs (RBAC parity with src/main/ipc/jobs.ipc.cjs)
    case 'jobs:list':
      requireBridgeRole(ALL, caller)
      return jobService.list(args || {})
    case 'jobs:get':
      requireBridgeRole(ALL, caller)
      return jobService.get(args)
    case 'jobs:create':
      requireBridgeRole(FRONT_DESK, caller)
      return jobService.create({ ...(args || {}), userId: caller.id })
    case 'jobs:updateStatus':
      requireBridgeRole(ALL, caller)
      if (args?.status === 'cancelled' && !FRONT_DESK.includes(caller.role)) {
        throw new Error('Access denied: only the front desk can cancel a job card.')
      }
      return jobService.updateStatus(args.id, args.status, args.cancellationReason, caller.id)
    case 'jobs:assignMechanic':
      requireBridgeRole(FRONT_DESK, caller)
      return jobService.assignMechanic(args.jobId, args.mechanicId, caller.id)
    case 'jobs:addTask':
      requireBridgeRole(WORKSHOP_ROLES, caller)
      return jobService.addTask(args.jobId, args.taskData)
    case 'jobs:updateTask':
      requireBridgeRole(WORKSHOP_ROLES, caller)
      return jobService.updateTask(args.taskId, args.taskData)
    case 'jobs:deleteTask':
      requireBridgeRole(WORKSHOP_ROLES, caller)
      return jobService.deleteTask(args)
    case 'jobs:addPart':
      requireBridgeRole(WORKSHOP_ROLES, caller)
      return jobService.addPart(args.jobId, { ...(args.partData || {}), userId: caller.id })
    case 'jobs:removePart':
      requireBridgeRole(WORKSHOP_ROLES, caller)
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

    // Invoices (RBAC parity with src/main/ipc/invoices.ipc.cjs)
    case 'invoices:list':
      requireBridgeRole(ALL, caller)
      return invoiceService.list(args || {})
    case 'invoices:get':
      requireBridgeRole(ALL, caller)
      return invoiceService.get(args)
    case 'invoices:getByJob':
      requireBridgeRole(ALL, caller)
      return invoiceService.getByJob(args)
    case 'invoices:generateFromJob': {
      requireBridgeRole(BILLING, caller)
      const normalizedOptions =
        args?.options && typeof args.options === 'object'
          ? { ...args.options, userId: caller.id }
          : { discount: args?.options || 0, userId: caller.id }
      return invoiceService.generateFromJob(args.jobId, normalizedOptions)
    }
    case 'invoices:void':
      requireBridgeAdmin(caller)
      return invoiceService.voidInvoice(args?.id, { reason: args?.reason, userId: caller.id })

    // Payments (RBAC parity with src/main/ipc/payments.ipc.cjs)
    case 'payments:record':
      requireBridgeRole(BILLING, caller)
      return paymentService.record({ ...(args || {}), userId: caller.id })
    case 'payments:listByInvoice':
      requireBridgeRole(ALL, caller)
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

    // Backup & Security (admin-only RBAC parity with src/main/ipc/backup.ipc.cjs & security.ipc.cjs)
    case 'backup:getStatus':
      requireBridgeAdmin(caller)
      return backupService.getBackupStatus({ isAdmin: true })
    case 'backup:getAlerts':
      requireBridgeCaller(caller)
      return backupService.getBackupStatus({ isAdmin: caller.role === R.ADMIN })
    case 'backup:inspectPath':
      requireBridgeAdmin(caller)
      return storageInspector.inspectBackupPath(args, dbHelper.getDbPath(), { forceRefresh: true })
    case 'backup:listExternalDrives':
      requireBridgeAdmin(caller)
      return storageInspector.listExternalDrives()
    case 'backup:selectFolder':
      requireBridgeAdmin(caller)
      return null
    case 'backup:setAutoConfig':
      requireBridgeAdmin(caller)
      return backupService.setAutoBackupConfig({ ...(args || {}), userId: caller.id })
    case 'backup:skipAutoSetup':
      requireBridgeAdmin(caller)
      return backupService.skipAutoBackupSetup({ userId: caller.id })
    case 'backup:create':
      requireBridgeAdmin(caller)
      return backupService.createBackup({ type: 'manual', userId: caller.id })
    case 'backup:createExternal':
      requireBridgeAdmin(caller)
      return backupService.createExternalBackup({ targetDir: args?.targetDir, userId: caller.id })
    case 'backup:list':
      requireBridgeCaller(caller)
      return backupService.listBackups()
    case 'backup:restore':
      requireBridgeAdmin(caller)
      authService.verifyAdminPassword(caller.id, args?.adminPassword, { purpose: 'restore_backup' })
      return backupService.restoreBackup({ ...(args || {}), userId: caller.id })
    case 'backup:openFolder':
      requireBridgeAdmin(caller)
      return backupService.openBackupFolder()
    case 'backup:selectFile':
      requireBridgeAdmin(caller)
      return null
    case 'security:getStatus':
      requireBridgeAdmin(caller)
      return {
        cipher: keyManager.CIPHER_NAME,
        keyStatus: keyManager.getKeystoreStatus(dbHelper.getCurrentDbDir()),
        auditChain: auditUtils.verifyAuditChain()
      }
    case 'security:getInitialRecoveryKey':
      requireBridgeAdmin(caller)
      return { recoveryKey: keyManager.revealRecoveryKey(dbHelper.getCurrentDbDir()), acknowledged: false }
    case 'security:revealRecoveryKey':
      requireBridgeAdmin(caller)
      authService.verifyAdminPassword(caller.id, args?.adminPassword, { purpose: 'reveal_recovery_key' })
      return { recoveryKey: keyManager.revealRecoveryKey(dbHelper.getCurrentDbDir()) }
    case 'security:acknowledgeRecoveryKey':
      requireBridgeAdmin(caller)
      return keyManager.acknowledgeRecoveryKey(dbHelper.getCurrentDbDir())
    case 'security:verifyAuditLog':
      requireBridgeAdmin(caller)
      return auditUtils.verifyAuditChain()
    case 'security:finishFirstRunSetup':
      requireBridgeAdmin(caller)
      return { success: true }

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
