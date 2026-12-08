const { ipcMain } = require('electron')
const settingsService = require('../services/settingsService.cjs')
const authIpc = require('./auth.ipc.cjs')

let accessAuthorize = null
try {
  accessAuthorize = require('./access.cjs').authorize
} catch (_) {}

const authorize = (event, allowedRoles = []) => {
  if (typeof accessAuthorize === 'function') {
    return accessAuthorize(event, allowedRoles)
  }
  const caller = authIpc.requireAuthenticatedSession(event)
  if (Array.isArray(allowedRoles) && allowedRoles.length > 0 && !allowedRoles.includes(caller.role)) {
    throw new Error(`Access denied: Unauthorized role (${caller.role}).`)
  }
  return caller
}

const register = () => {
  ipcMain.handle('settings:getAll', async (event) => {
    authorize(event)
    return settingsService.getAll()
  })

  ipcMain.handle('settings:get', async (event, key) => {
    authorize(event)
    return settingsService.get(key)
  })

  ipcMain.handle('settings:update', async (event, { key, value }) => {
    const caller = authorize(event, ['admin_owner'])
    return settingsService.update(key, value, { callerUserId: caller.id })
  })

  ipcMain.handle('settings:updateMultiple', async (event, settingsMap) => {
    const caller = authorize(event, ['admin_owner'])
    return settingsService.updateMultiple(settingsMap, { callerUserId: caller.id })
  })

  ipcMain.handle('settings:getAuditLogs', async (event, options) => {
    authorize(event)
    return settingsService.getAuditLogs(options)
  })
}

module.exports = { register }
