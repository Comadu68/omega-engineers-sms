const vehicleService = require('../services/vehicleService.cjs')
const { authorize, R, ALL, FRONT_DESK, resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('vehicles:list', async (event, filters) => {
    authorize(event, ALL)
    return vehicleService.list(filters)
  })

  ipcMain.handle('vehicles:get', async (event, id) => {
    authorize(event, ALL)
    return vehicleService.get(id)
  })

  ipcMain.handle('vehicles:create', async (event, data) => {
    authorize(event, FRONT_DESK)
    return vehicleService.create(data)
  })

  ipcMain.handle('vehicles:update', async (event, { id, data } = {}) => {
    authorize(event, FRONT_DESK)
    return vehicleService.update(id, data)
  })

  ipcMain.handle('vehicles:remove', async (event, id) => {
    authorize(event, [R.ADMIN])
    return vehicleService.remove(id)
  })
}

module.exports = { register }
