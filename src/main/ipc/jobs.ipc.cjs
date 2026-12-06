const jobService = require('../services/jobService.cjs')
const { authorize, R, ALL, FRONT_DESK, resolveIpcMain } = require('../utils/ipcAuthorize.cjs')

const WORKSHOP_ROLES = Object.freeze([R.ADMIN, R.RECEPTIONIST, R.MECHANIC])

const register = (customIpcMain = null) => {
  const ipcMain = resolveIpcMain(customIpcMain)

  ipcMain.handle('jobs:list', async (event, filters) => {
    authorize(event, ALL)
    return jobService.list(filters)
  })

  ipcMain.handle('jobs:get', async (event, id) => {
    authorize(event, ALL)
    return jobService.get(id)
  })

  ipcMain.handle('jobs:create', async (event, data) => {
    const caller = authorize(event, FRONT_DESK)
    return jobService.create({ ...(data || {}), userId: caller.id })
  })

  ipcMain.handle('jobs:updateStatus', async (event, { id, status, cancellationReason } = {}) => {
    const caller = authorize(event, ALL)
    if (status === 'cancelled' && !FRONT_DESK.includes(caller.role)) {
      throw new Error('Access denied: only the front desk can cancel a job card.')
    }
    return jobService.updateStatus(id, status, cancellationReason, caller.id)
  })

  ipcMain.handle('jobs:assignMechanic', async (event, { jobId, mechanicId } = {}) => {
    const caller = authorize(event, FRONT_DESK)
    return jobService.assignMechanic(jobId, mechanicId, caller.id)
  })

  ipcMain.handle('jobs:addTask', async (event, { jobId, taskData } = {}) => {
    authorize(event, WORKSHOP_ROLES)
    return jobService.addTask(jobId, taskData)
  })

  ipcMain.handle('jobs:updateTask', async (event, { taskId, taskData } = {}) => {
    authorize(event, WORKSHOP_ROLES)
    return jobService.updateTask(taskId, taskData)
  })

  ipcMain.handle('jobs:deleteTask', async (event, taskId) => {
    authorize(event, WORKSHOP_ROLES)
    return jobService.deleteTask(taskId)
  })

  ipcMain.handle('jobs:addPart', async (event, { jobId, partData } = {}) => {
    const caller = authorize(event, WORKSHOP_ROLES)
    return jobService.addPart(jobId, { ...(partData || {}), userId: caller.id })
  })

  ipcMain.handle('jobs:removePart', async (event, jobPartId) => {
    authorize(event, WORKSHOP_ROLES)
    return jobService.removePart(jobPartId)
  })
}

module.exports = { register }
