const { ipcMain } = require('electron')
const inventoryService = require('../services/inventoryService.cjs')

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

const { authorize, R, ALL } = access
const WRITE_ROLES = [R.ADMIN, R.BILL]

const register = () => {
  ipcMain.handle('inventory:list', async (event, filters) => {
    authorize(event, ALL)
    return inventoryService.list(filters)
  })

  ipcMain.handle('inventory:get', async (event, id) => {
    authorize(event, ALL)
    return inventoryService.get(id)
  })

  ipcMain.handle('inventory:createItem', async (event, data) => {
    authorize(event, WRITE_ROLES)
    return inventoryService.createItem(data)
  })

  ipcMain.handle('inventory:updateItem', async (event, { id, data }) => {
    authorize(event, WRITE_ROLES)
    return inventoryService.updateItem(id, data)
  })

  ipcMain.handle('inventory:receiveBatch', async (event, data) => {
    const caller = authorize(event, WRITE_ROLES)
    return inventoryService.receiveBatch({ ...data, userId: caller.id })
  })

  ipcMain.handle('inventory:getSummary', async (event) => {
    authorize(event, ALL)
    return inventoryService.getSummary()
  })

  ipcMain.handle('inventory:getSuppliers', async (event, options) => {
    authorize(event, ALL)
    return inventoryService.getSuppliers(options)
  })

  ipcMain.handle('inventory:createSupplier', async (event, data) => {
    authorize(event, WRITE_ROLES)
    return inventoryService.createSupplier(data)
  })

  ipcMain.handle('inventory:updateSupplier', async (event, { id, data }) => {
    authorize(event, WRITE_ROLES)
    return inventoryService.updateSupplier(id, data)
  })

  ipcMain.handle('inventory:deactivateSupplier', async (event, { id, isActive }) => {
    authorize(event, WRITE_ROLES)
    return inventoryService.deactivateSupplier(id, isActive)
  })

  ipcMain.handle('inventory:getPurchaseBatches', async (event, filters) => {
    authorize(event, ALL)
    return inventoryService.getPurchaseBatches(filters)
  })
}

module.exports = { register }
