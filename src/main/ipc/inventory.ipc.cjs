const inventoryService = require('../services/inventoryService.cjs')
const { authorize, ALL, BILLING } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('inventory:list', async (event, filters) => {
    authorize(event, ALL)
    return inventoryService.list(filters)
  })

  ipcMain.handle('inventory:get', async (event, id) => {
    authorize(event, ALL)
    return inventoryService.get(id)
  })

  ipcMain.handle('inventory:createItem', async (event, data) => {
    authorize(event, BILLING)
    return inventoryService.createItem(data)
  })

  ipcMain.handle('inventory:updateItem', async (event, { id, data } = {}) => {
    authorize(event, BILLING)
    return inventoryService.updateItem(id, data)
  })

  ipcMain.handle('inventory:receiveBatch', async (event, data) => {
    const caller = authorize(event, BILLING)
    return inventoryService.receiveBatch({ ...(data || {}), userId: caller.id })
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
    authorize(event, BILLING)
    return inventoryService.createSupplier(data)
  })

  ipcMain.handle('inventory:updateSupplier', async (event, { id, data } = {}) => {
    authorize(event, BILLING)
    return inventoryService.updateSupplier(id, data)
  })

  ipcMain.handle('inventory:deactivateSupplier', async (event, { id, isActive } = {}) => {
    authorize(event, BILLING)
    return inventoryService.deactivateSupplier(id, isActive)
  })

  ipcMain.handle('inventory:getPurchaseBatches', async (event, filters) => {
    authorize(event, ALL)
    return inventoryService.getPurchaseBatches(filters)
  })
}

module.exports = { register }
