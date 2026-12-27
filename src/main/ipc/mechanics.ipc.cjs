const mechanicService = require('../services/mechanicService.cjs')
const { authorize, R, ALL, FRONT_DESK } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const STATUS_ROLES = [R.ADMIN, R.FRONT, R.MECH]

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('mechanics:list', async (event) => {
    authorize(event, ALL)
    return mechanicService.list()
  })

  ipcMain.handle('mechanics:get', async (event, id) => {
    authorize(event, ALL)
    return mechanicService.get(id)
  })

  ipcMain.handle('mechanics:create', async (event, data) => {
    const caller = authorize(event, FRONT_DESK)
    return mechanicService.create(data, { callerUserId: caller.id })
  })

  ipcMain.handle('mechanics:update', async (event, { id, data } = {}) => {
    const caller = authorize(event, FRONT_DESK)
    return mechanicService.update(id, data, { callerUserId: caller.id })
  })

  ipcMain.handle('mechanics:updateStatus', async (event, { id, status } = {}) => {
    const caller = authorize(event, STATUS_ROLES)
    return mechanicService.updateStatus(id, status, { callerUserId: caller.id })
  })
}

module.exports = { register }
