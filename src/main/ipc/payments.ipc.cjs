const paymentService = require('../services/paymentService.cjs')
const { authorize, ALL, BILLING, resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('payments:record', async (event, payload) => {
    const caller = authorize(event, BILLING)
    return paymentService.record({ ...(payload || {}), userId: caller.id })
  })

  ipcMain.handle('payments:listByInvoice', async (event, invoiceId) => {
    authorize(event, ALL)
    return paymentService.listByInvoice(invoiceId)
  })
}

module.exports = { register }
