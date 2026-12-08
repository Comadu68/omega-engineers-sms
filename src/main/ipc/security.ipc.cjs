const dbHelper = require('../../database/db.cjs')
const keyManager = require('../services/keyManager.cjs')
const authService = require('../services/authService.cjs')
const settingsService = require('../services/settingsService.cjs')
const auditUtils = require('../utils/auditUtils.cjs')
const { authorize, R } = require('./access.cjs')
const { isFirstRunSetupSession, clearFirstRunSetupFlag } = require('./auth.ipc.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')
const { notifyAlertsUpdated } = require('./backup.ipc.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('security:getStatus', async (event) => {
    authorize(event, [R.ADMIN])
    const dbDir = dbHelper.getCurrentDbDir()
    const keyStatus = dbDir ? keyManager.getKeystoreStatus(dbDir) : { initialized: false, recoveryKeyAcknowledged: true }
    const auditChain = auditUtils.verifyAuditChain()
    const rawIdle = Number(settingsService.get('idle_lock_minutes'))
    return {
      cipher: keyManager.CIPHER_NAME,
      keyStatus,
      auditChain,
      idleLockMinutes: Number.isFinite(rawIdle) ? rawIdle : 15
    }
  })

  ipcMain.handle('security:getInitialRecoveryKey', async (event) => {
    authorize(event, [R.ADMIN])
    const dbDir = dbHelper.getCurrentDbDir()
    if (!dbDir) {
      throw new Error('Recovery Key is unavailable for in-memory databases.')
    }
    const status = keyManager.getKeystoreStatus(dbDir)
    if (status.recoveryKeyAcknowledged && !isFirstRunSetupSession(event)) {
      throw new Error('Step-up password verification required to view your Recovery Key.')
    }
    return {
      recoveryKey: keyManager.revealRecoveryKey(dbDir),
      acknowledged: status.recoveryKeyAcknowledged
    }
  })

  ipcMain.handle('security:revealRecoveryKey', async (event, payload) => {
    const caller = authorize(event, [R.ADMIN])
    const adminPassword = typeof payload === 'string' ? payload : payload?.adminPassword
    authService.verifyAdminPassword(caller.id, adminPassword, { purpose: 'reveal_recovery_key' })

    const dbDir = dbHelper.getCurrentDbDir()
    if (!dbDir) {
      throw new Error('Recovery Key is unavailable for in-memory databases.')
    }
    const recoveryKey = keyManager.revealRecoveryKey(dbDir)
    auditUtils.logAudit({
      userId: caller.id,
      action: 'recovery_key_viewed',
      entityType: 'security',
      entityId: 'recovery_key',
      details: { username: caller.username }
    })
    return { recoveryKey }
  })

  ipcMain.handle('security:acknowledgeRecoveryKey', async (event) => {
    const caller = authorize(event, [R.ADMIN])
    const dbDir = dbHelper.getCurrentDbDir()
    if (!dbDir) {
      throw new Error('Keystore is unavailable for in-memory databases.')
    }
    const updated = keyManager.acknowledgeRecoveryKey(dbDir)
    auditUtils.logAudit({
      userId: caller.id,
      action: 'recovery_key_acknowledged',
      entityType: 'security',
      entityId: 'recovery_key',
      details: { username: caller.username }
    })
    notifyAlertsUpdated()
    return updated
  })

  ipcMain.handle('security:verifyAuditLog', async (event) => {
    const caller = authorize(event, [R.ADMIN])
    const report = auditUtils.verifyAuditChain()
    auditUtils.logAudit({
      userId: caller.id,
      action: 'audit_integrity_checked',
      entityType: 'security',
      entityId: 'audit_log',
      details: {
        valid: report.valid,
        totalRows: report.totalRows,
        chainedRows: report.chainedRows,
        brokenAtId: report.brokenAtId
      }
    })
    return report
  })

  ipcMain.handle('security:finishFirstRunSetup', async (event) => {
    authorize(event, [R.ADMIN])
    clearFirstRunSetupFlag(event)
    notifyAlertsUpdated()
    return { success: true }
  })
}

module.exports = { register }
