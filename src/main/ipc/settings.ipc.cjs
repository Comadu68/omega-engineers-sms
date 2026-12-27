const settingsService = require('../services/settingsService.cjs')
const { authorize, R, ALL } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')
const { notifyAlertsUpdated } = require('./backup.ipc.cjs')

const PROTECTED_BACKUP_SETTINGS = new Set([
  'auto_backup_dir',
  'auto_backup_skipped',
  'auto_backup_same_disk_ack',
  'last_auto_backup_at',
  'last_auto_backup_error',
  'last_external_backup_at',
  'last_external_backup_drive',
  'system_installed_at'
])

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
    const caller = authorize(event, [R.ADMIN])
    if (PROTECTED_BACKUP_SETTINGS.has(String(key))) {
      throw new Error('This setting is managed by the secure backup engine and cannot be modified directly.')
    }
    const updated = settingsService.update(key, value, { callerUserId: caller.id })
    if (String(key) === 'idle_lock_minutes') {
      notifyAlertsUpdated()
    }
    return updated
  })

  ipcMain.handle('settings:updateMultiple', async (event, settingsMap) => {
    const caller = authorize(event, [R.ADMIN])
    const sanitized = {}
    if (settingsMap && typeof settingsMap === 'object') {
      for (const [k, v] of Object.entries(settingsMap)) {
        if (!PROTECTED_BACKUP_SETTINGS.has(k)) {
          sanitized[k] = v
        }
      }
    }
    return settingsService.updateMultiple(sanitized, { callerUserId: caller.id })
  })

  ipcMain.handle('settings:getAuditLogs', async (event, options) => {
    authorize(event, ALL)
    return settingsService.getAuditLogs(options)
  })
}

module.exports = { register }
