const backupService = require('./backupService.cjs')

const INITIAL_DELAY_MS = 15 * 1000
const CHECK_INTERVAL_MS = 30 * 60 * 1000

let initialTimer = null
let recurringTimer = null
let isRunningTick = false

const executeTick = (onUpdateCallback) => {
  if (isRunningTick) return { ran: false, skippedInFlight: true }
  isRunningTick = true
  try {
    const result = backupService.runDueAutoBackupIfNeeded(Date.now())
    if (result && result.ran && typeof onUpdateCallback === 'function') {
      try {
        onUpdateCallback(result)
      } catch (_) {}
    }
    return result
  } finally {
    isRunningTick = false
  }
}

const startScheduler = (onUpdateCallback = null, { initialDelayMs = INITIAL_DELAY_MS, intervalMs = CHECK_INTERVAL_MS } = {}) => {
  stopScheduler()

  initialTimer = setTimeout(() => {
    initialTimer = null
    executeTick(onUpdateCallback)
  }, initialDelayMs)

  if (typeof initialTimer.unref === 'function') {
    initialTimer.unref()
  }

  recurringTimer = setInterval(() => {
    executeTick(onUpdateCallback)
  }, intervalMs)

  if (typeof recurringTimer.unref === 'function') {
    recurringTimer.unref()
  }
}

const stopScheduler = () => {
  if (initialTimer) {
    clearTimeout(initialTimer)
    initialTimer = null
  }
  if (recurringTimer) {
    clearInterval(recurringTimer)
    recurringTimer = null
  }
}

module.exports = {
  INITIAL_DELAY_MS,
  CHECK_INTERVAL_MS,
  executeTick,
  startScheduler,
  stopScheduler
}
