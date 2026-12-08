const settingsService = require('../services/settingsService.cjs')
const { authorize, R, ALL } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('settings:getAll', async (event) => {
    authorize(event, ALL)
    return settingsService.getAll()
  })

  ipcMain.handle('settings:get', async (event, key) => {
    authorize(event, ALL)
    return settingsService.get(key)
  })

  ipcMain.handle('settings:update', async (event, { key, value } = {}) => {
    authorize(event, [R.ADMIN])
    return settingsService.update(key, value)
  })

  ipcMain.handle('settings:updateMultiple', async (event, settingsMap) => {
    authorize(event, [R.ADMIN])
    return settingsService.updateMultiple(settingsMap)
  })

  ipcMain.handle('settings:getAuditLogs', async (event, options) => {
    authorize(event, ALL)
    return settingsService.getAuditLogs(options)
  })
}

module.exports = { register }
