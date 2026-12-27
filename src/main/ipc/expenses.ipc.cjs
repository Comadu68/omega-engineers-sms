const expenseService = require('../services/expenseService.cjs')
const { authorize, BILLING } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('expenses:list', async (event, filters) => {
    authorize(event, BILLING)
    return expenseService.list(filters)
  })

  ipcMain.handle('expenses:create', async (event, data) => {
    const caller = authorize(event, BILLING)
    return expenseService.create({ ...(data || {}), userId: caller.id })
  })

  ipcMain.handle('expenses:remove', async (event, id) => {
    const caller = authorize(event, BILLING)
    return expenseService.remove(id, { userId: caller.id })
  })

  ipcMain.handle('expenses:getCategories', async (event) => {
    authorize(event, BILLING)
    return expenseService.getCategories()
  })
}

module.exports = { register }
