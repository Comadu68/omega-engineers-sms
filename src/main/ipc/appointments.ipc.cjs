const appointmentService = require('../services/appointmentService.cjs')
const { authorize, R, FRONT_DESK } = require('./access.cjs')
const { resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const READ_ROLES = [R.ADMIN, R.FRONT, R.MECH]

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('appointments:list', async (event, filters) => {
    authorize(event, READ_ROLES)
    return appointmentService.list(filters)
  })

  ipcMain.handle('appointments:get', async (event, id) => {
    authorize(event, READ_ROLES)
    return appointmentService.get(id)
  })

  ipcMain.handle('appointments:getById', async (event, id) => {
    authorize(event, READ_ROLES)
    return appointmentService.get(id)
  })

  ipcMain.handle('appointments:getMonthlyAvailability', async (event, { year, month } = {}) => {
    authorize(event, READ_ROLES)
    return appointmentService.getMonthlyAvailability(year, month)
  })

  ipcMain.handle('appointments:checkAvailability', async (event, data) => {
    authorize(event, READ_ROLES)
    return appointmentService.checkAvailability(data)
  })

  ipcMain.handle('appointments:checkSlot', async (event, data) => {
    authorize(event, READ_ROLES)
    return appointmentService.checkAvailability(data)
  })

  ipcMain.handle('appointments:todayCount', async (event) => {
    authorize(event, READ_ROLES)
    const today = new Date().toISOString().slice(0, 10)
    const list = appointmentService.list({ date: today })
    return list.filter((a) => a.status !== 'cancelled' && a.status !== 'no_show').length
  })

  ipcMain.handle('appointments:create', async (event, data) => {
    const caller = authorize(event, FRONT_DESK)
    return appointmentService.create({ ...(data || {}), userId: caller.id })
  })

  ipcMain.handle('appointments:update', async (event, data) => {
    authorize(event, FRONT_DESK)
    if (data && data.id && data.status) {
      return appointmentService.updateStatus(data.id, data.status)
    }
    return appointmentService.updateStatus(data?.id, data?.status)
  })

  ipcMain.handle('appointments:updateStatus', async (event, { id, status } = {}) => {
    authorize(event, FRONT_DESK)
    return appointmentService.updateStatus(id, status)
  })
}

module.exports = { register }
