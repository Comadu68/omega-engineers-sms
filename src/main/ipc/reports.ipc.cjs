const reportService = require('../services/reportService.cjs')
const { authorize, R } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('reports:dailySummary', async (event, date) => {
    authorize(event, [R.ADMIN])
    return reportService.dailySummary(date)
  })

  ipcMain.handle('reports:jobCards', async (event, filters) => {
    authorize(event, [R.ADMIN])
    return reportService.jobCardsReport(filters)
  })

  ipcMain.handle('reports:sales', async (event, filters) => {
    authorize(event, [R.ADMIN])
    return reportService.salesReport(filters)
  })

  ipcMain.handle('reports:inventory', async (event) => {
    authorize(event, [R.ADMIN])
    return reportService.inventoryReport()
  })

  ipcMain.handle('reports:mechanicPerformance', async (event, filters) => {
    authorize(event, [R.ADMIN])
    return reportService.mechanicPerformanceReport(filters)
  })
}

module.exports = { register }
