const backupService = require('../services/backupService.cjs')
const { authorize, R, ALL } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('backup:create', async (event) => {
    authorize(event, [R.ADMIN])
    return backupService.createBackup()
  })

  ipcMain.handle('backup:list', async (event) => {
    authorize(event, ALL)
    return backupService.listBackups()
  })

  ipcMain.handle('backup:restore', async (event, filePath) => {
    authorize(event, [R.ADMIN])
    return backupService.restoreBackup(filePath)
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
      filters: [{ name: 'SQLite Database', extensions: ['db'] }],
      properties: ['openFile']
    })
    if (result.canceled || !result.filePaths.length) return null
    return result.filePaths[0]
  })
}

module.exports = { register }
