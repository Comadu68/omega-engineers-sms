const customerService = require('../services/customerService.cjs')
const { authorize, R, ALL, FRONT_DESK, resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('customers:list', async (event, filters) => {
    authorize(event, ALL)
    return customerService.list(filters)
  })

  ipcMain.handle('customers:get', async (event, id) => {
    authorize(event, ALL)
    return customerService.get(id)
  })

  ipcMain.handle('customers:create', async (event, data) => {
    authorize(event, FRONT_DESK)
    return customerService.create(data)
  })

  ipcMain.handle('customers:update', async (event, { id, data } = {}) => {
    authorize(event, FRONT_DESK)
    return customerService.update(id, data)
  })

  ipcMain.handle('customers:remove', async (event, id) => {
    authorize(event, [R.ADMIN])
    return customerService.remove(id)
  })

  ipcMain.handle('customers:findDuplicates', async (event, { phone, excludeId } = {}) => {
    authorize(event, ALL)
    return customerService.findDuplicates(phone, excludeId)
  })
}

module.exports = { register }
