const fs = require('fs')
const path = require('path')
const authIpc = require('../ipc/auth.ipc.cjs')

const R = Object.freeze({
  ADMIN: 'admin_owner',
  RECEPTIONIST: 'receptionist_service_advisor',
  MECHANIC: 'mechanic',
  BILLING: 'inventory_billing'
})

const ALL = Object.freeze([R.ADMIN, R.RECEPTIONIST, R.MECHANIC, R.BILLING])
const FRONT_DESK = Object.freeze([R.ADMIN, R.RECEPTIONIST])
const BILLING = Object.freeze([R.ADMIN, R.BILLING])

const ACCESS_MODULE_PATH = path.join(__dirname, '..', 'ipc', 'access.cjs')

/**
 * Authorize an IPC caller using Pathum's shared access.cjs module when present,
 * or auth.ipc.cjs's webContents-bound SQLite session verifier otherwise.
 */
const authorize = (event, allowedRoles = ALL) => {
  if (fs.existsSync(ACCESS_MODULE_PATH)) {
    const externalAccess = require(ACCESS_MODULE_PATH)
    if (typeof externalAccess?.authorize === 'function') {
      return externalAccess.authorize(event, allowedRoles)
    }
  }

  const caller = authIpc.requireAuthenticatedSession(event)
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(caller.role)) {
    throw new Error(
      `Access denied: Unauthorized role (${caller.role}). Required: ${allowedRoles.join(', ')}`
    )
  }
  return caller
}

/**
 * Resolve Electron's ipcMain lazily or accept an injected mock ipcMain for tests.
 */
const resolveIpcMain = (customIpcMain = null) => {
  if (customIpcMain && typeof customIpcMain.handle === 'function') {
    return customIpcMain
  }
  const { ipcMain } = require('electron')
  return ipcMain
}

module.exports = {
  R,
  ALL,
  FRONT_DESK,
  BILLING,
  authorize,
  resolveIpcMain
}
