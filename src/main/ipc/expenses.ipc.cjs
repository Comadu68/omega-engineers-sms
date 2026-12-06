const { ipcMain } = require('electron')
const expenseService = require('../services/expenseService.cjs')

let access
try {
  access = require('./access.cjs')
} catch (_) {
  const { requireAuthenticatedSession } = require('./auth.ipc.cjs')
  const R = {
    ADMIN: 'admin_owner',
    BILL: 'inventory_billing',
    MECH: 'mechanic',
    RECEP: 'receptionist_service_advisor'
  }
  const ALL = [R.ADMIN, R.BILL, R.MECH, R.RECEP]
  const BILLING = [R.ADMIN, R.BILL]
  const authorize = (event, allowedRoles = ALL) => {
    const caller = requireAuthenticatedSession(event)
    if (!allowedRoles.includes(caller.role)) {
      throw new Error(`Access denied: Unauthorized role (${caller.role}). Required: ${allowedRoles.join(', ')}`)
    }
    return caller
  }
  access = { authorize, R, ALL, BILLING }
}

const { authorize, R } = access
const EXPENSE_ROLES = [R.ADMIN, R.BILL]

const register = () => {
  ipcMain.handle('expenses:list', async (event, filters) => {
    authorize(event, EXPENSE_ROLES)
    return expenseService.list(filters)
  })

  ipcMain.handle('expenses:create', async (event, data) => {
    const caller = authorize(event, EXPENSE_ROLES)
    return expenseService.create({ ...data, userId: caller.id })
  })

  ipcMain.handle('expenses:remove', async (event, id) => {
    const caller = authorize(event, EXPENSE_ROLES)
    return expenseService.remove(id, { userId: caller.id })
  })

  ipcMain.handle('expenses:getCategories', async (event) => {
    authorize(event, EXPENSE_ROLES)
    return expenseService.getCategories()
  })
}

module.exports = { register }
