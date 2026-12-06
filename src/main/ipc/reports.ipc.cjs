const { ipcMain } = require('electron')
const reportService = require('../services/reportService.cjs')

let access
try {
  access = require('./access.cjs')
} catch (_) {
  const { requireAuthenticatedSession } = require('./auth.ipc.cjs')
  const R = {
    ADMIN: 'admin_owner',
    BILL: 'inventory_billing',
    MECH: 'mechanic',
    RECEP: 'receptionist_service_advisor'
  }
  const ALL = [R.ADMIN, R.BILL, R.MECH, R.RECEP]
  const BILLING = [R.ADMIN, R.BILL]
  const authorize = (event, allowedRoles = ALL) => {
    const caller = requireAuthenticatedSession(event)
    if (!allowedRoles.includes(caller.role)) {
      throw new Error(`Access denied: Unauthorized role (${caller.role}). Required: ${allowedRoles.join(', ')}`)
    }
    return caller
  }
  access = { authorize, R, ALL, BILLING }
}

const { authorize, R, ALL } = access
const ADMIN_ONLY = [R.ADMIN]
const MONEY_ROLES = [R.ADMIN, R.BILL]

const register = () => {
  ipcMain.handle('reports:dailySummary', async (event, date) => {
    authorize(event, ADMIN_ONLY)
    return reportService.dailySummary(date)
  })

  ipcMain.handle('reports:jobCards', async (event, filters) => {
    authorize(event, ADMIN_ONLY)
    return reportService.jobCardsReport(filters)
  })

  ipcMain.handle('reports:sales', async (event, filters) => {
    authorize(event, ADMIN_ONLY)
    return reportService.salesReport(filters)
  })

  ipcMain.handle('reports:inventory', async (event) => {
    authorize(event, ADMIN_ONLY)
    return reportService.inventoryReport()
  })

  ipcMain.handle('reports:mechanicPerformance', async (event, filters) => {
    authorize(event, ADMIN_ONLY)
    return reportService.mechanicPerformanceReport(filters)
  })

  ipcMain.handle('reports:dashboardKpis', async (event) => {
    const caller = authorize(event, ALL)
    return reportService.dashboardKpis({
      includeMoney: MONEY_ROLES.includes(caller.role)
    })
  })

  ipcMain.handle('reports:dailyClose', async (event, payload) => {
    authorize(event, ADMIN_ONLY)
    const opts = typeof payload === 'string' ? { date: payload } : (payload || {})
    return reportService.dailyClose(opts)
  })

  ipcMain.handle('reports:saveDailyClose', async (event, payload) => {
    const caller = authorize(event, ADMIN_ONLY)
    return reportService.saveDailyClose({ ...(payload || {}), userId: caller.id })
  })
}

module.exports = { register }
