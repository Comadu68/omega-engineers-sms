const { ipcMain, dialog } = require('electron')
const backupService = require('../services/backupService.cjs')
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
  ipcMain.handle('backup:create', async (event) => {
    const caller = authorize(event, ['admin_owner'])
    return backupService.createBackup({ callerUserId: caller.id })
  })

  ipcMain.handle('backup:list', async (event) => {
    authorize(event)
    return backupService.listBackups()
  })

  ipcMain.handle('backup:restore', async (event, target) => {
    const caller = authorize(event, ['admin_owner'])
    const result = backupService.restoreBackup(target, { callerUserId: caller.id })
    authIpc.clearAllSessions()
    return { ...result, requiresReauth: true }
  })

  ipcMain.handle('backup:openFolder', async (event) => {
    authorize(event, ['admin_owner'])
    return backupService.openBackupFolder()
  })

  ipcMain.handle('backup:selectFile', async (event) => {
    authorize(event, ['admin_owner'])
    const result = await dialog.showOpenDialog({
      title: 'Select Omega Engineers Database Backup',
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })
}

module.exports = { register }
