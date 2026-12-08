const { ipcMain } = require('electron')
const mechanicService = require('../services/mechanicService.cjs')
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
  ipcMain.handle('mechanics:list', async (event) => {
    authorize(event)
    return mechanicService.list()
  })

  ipcMain.handle('mechanics:get', async (event, id) => {
    authorize(event)
    return mechanicService.get(id)
  })

  ipcMain.handle('mechanics:create', async (event, data) => {
    const caller = authorize(event, ['admin_owner', 'receptionist_service_advisor'])
    return mechanicService.create(data, { callerUserId: caller.id })
  })

  ipcMain.handle('mechanics:update', async (event, { id, data }) => {
    const caller = authorize(event, ['admin_owner', 'receptionist_service_advisor'])
    return mechanicService.update(id, data, { callerUserId: caller.id })
  })

  ipcMain.handle('mechanics:updateStatus', async (event, { id, status }) => {
    const caller = authorize(event, ['admin_owner', 'receptionist_service_advisor', 'mechanic'])
    return mechanicService.updateStatus(id, status, { callerUserId: caller.id })
  })
}

module.exports = { register }
