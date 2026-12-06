const invoiceService = require('../services/invoiceService.cjs')
const { authorize, R, ALL, BILLING, resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('invoices:list', async (event, filters) => {
    authorize(event, ALL)
    return invoiceService.list(filters)
  })

  ipcMain.handle('invoices:get', async (event, id) => {
    authorize(event, ALL)
    return invoiceService.get(id)
  })

  ipcMain.handle('invoices:getByJob', async (event, jobId) => {
    authorize(event, ALL)
    return invoiceService.getByJob(jobId)
  })

  ipcMain.handle('invoices:generateFromJob', async (event, { jobId, options } = {}) => {
    const caller = authorize(event, BILLING)
    const normalizedOptions =
      options && typeof options === 'object'
        ? { ...options, userId: caller.id }
        : { discount: options || 0, userId: caller.id }
    return invoiceService.generateFromJob(jobId, normalizedOptions)
  })

  ipcMain.handle('invoices:void', async (event, { id, reason } = {}) => {
    const caller = authorize(event, [R.ADMIN])
    return invoiceService.voidInvoice(id, { reason, userId: caller.id })
  })
}

module.exports = { register }
