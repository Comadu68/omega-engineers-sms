const backupService = require('../services/backupService.cjs')
const storageInspector = require('../services/storageInspector.cjs')
const authService = require('../services/authService.cjs')
const dbHelper = require('../../database/db.cjs')
const { authorize, R, ALL } = require('./access.cjs')
const { isFirstRunSetupSession, clearFirstRunSetupFlag } = require('./auth.ipc.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const notifyAlertsUpdated = () => {
  try {
    const electron = require('electron')
    if (electron && electron.BrowserWindow && typeof electron.BrowserWindow.getAllWindows === 'function') {
      for (const win of electron.BrowserWindow.getAllWindows()) {
        if (win && !win.isDestroyed() && win.webContents && !win.webContents.isDestroyed()) {
          win.webContents.send('backup:alertsUpdated')
        }
      }
    }
  } catch (_) {}
}

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('backup:getStatus', async (event) => {
    authorize(event, [R.ADMIN])
    return backupService.getBackupStatus({ isAdmin: true })
  })

  ipcMain.handle('backup:getAlerts', async (event) => {
    const caller = authorize(event, ALL)
    return backupService.getBackupStatus({ isAdmin: caller.role === R.ADMIN })
  })

  ipcMain.handle('backup:inspectPath', async (event, dirPath) => {
    authorize(event, [R.ADMIN])
    return storageInspector.inspectBackupPath(dirPath, dbHelper.getDbPath(), {
      forceRefresh: true,
      checkWritable: true
    })
  })

  ipcMain.handle('backup:listExternalDrives', async (event) => {
    authorize(event, [R.ADMIN])
    return storageInspector.listExternalDrives()
  })

  ipcMain.handle('backup:selectFolder', async (event) => {
    authorize(event, [R.ADMIN])
    const { dialog } = require('electron')
    const result = await dialog.showOpenDialog({
      title: 'Select Backup Destination Folder',
      properties: ['openDirectory', 'createDirectory']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })

  ipcMain.handle('backup:setAutoConfig', async (event, payload) => {
    const caller = authorize(event, [R.ADMIN])
    const {
      dirPath,
      sameDiskAcknowledged = false,
      retentionCount,
      runImmediateBackup = true,
      adminPassword
    } = payload || {}

    if (!isFirstRunSetupSession(event)) {
      authService.verifyAdminPassword(caller.id, adminPassword, { purpose: 'set_auto_backup_config' })
    }

    const res = await backupService.setAutoBackupConfig({
      dirPath,
      sameDiskAcknowledged: Boolean(sameDiskAcknowledged),
      retentionCount,
      runImmediateBackup: Boolean(runImmediateBackup),
      userId: caller.id
    })
    clearFirstRunSetupFlag(event)
    notifyAlertsUpdated()
    return res
  })

  ipcMain.handle('backup:skipAutoSetup', async (event) => {
    const caller = authorize(event, [R.ADMIN])
    const res = backupService.skipAutoBackupSetup({ userId: caller.id })
    clearFirstRunSetupFlag(event)
    notifyAlertsUpdated()
    return res
  })

  ipcMain.handle('backup:create', async (event) => {
    const caller = authorize(event, [R.ADMIN])
    const res = backupService.createBackup({ type: 'manual', userId: caller.id })
    notifyAlertsUpdated()
    return res
  })

  ipcMain.handle('backup:createExternal', async (event, payload) => {
    const caller = authorize(event, [R.ADMIN])
    const targetDir = typeof payload === 'string' ? payload : payload?.targetDir
    const res = await backupService.createExternalBackup({ targetDir, userId: caller.id })
    notifyAlertsUpdated()
    return res
  })

  ipcMain.handle('backup:list', async (event) => {
    authorize(event, ALL)
    return backupService.listBackups()
  })

  ipcMain.handle('backup:restore', async (event, payload) => {
    const caller = authorize(event, [R.ADMIN])
    const opts =
      typeof payload === 'string'
        ? { filePath: payload }
        : payload && typeof payload === 'object'
          ? payload
          : {}

    authService.verifyAdminPassword(caller.id, opts.adminPassword, { purpose: 'restore_backup' })

    const res = backupService.restoreBackup({
      filePath: opts.filePath,
      recoveryKey: opts.recoveryKey || null,
      allowLegacyPlaintext: Boolean(opts.allowLegacyPlaintext),
      userId: caller.id
    })
    notifyAlertsUpdated()
    return res
  })

  ipcMain.handle('backup:openFolder', async (event) => {
    authorize(event, [R.ADMIN])
    return backupService.openBackupFolder()
  })

  ipcMain.handle('backup:selectFile', async (event) => {
    authorize(event, [R.ADMIN])
    const { dialog } = require('electron')
    const result = await dialog.showOpenDialog({
      title: 'Select Omega Engineers Database Backup',
      filters: [
        { name: 'Omega Backup Files (.obak, .db)', extensions: ['obak', 'db'] },
        { name: 'Omega Encrypted Backup (.obak)', extensions: ['obak'] },
        { name: 'Legacy SQLite Database (.db)', extensions: ['db'] }
      ],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })
}

module.exports = { register, notifyAlertsUpdated }
