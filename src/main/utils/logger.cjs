const fs = require('fs')
const path = require('path')
const os = require('os')

let resolvedLogPath = null

const getLogFilePath = () => {
  if (resolvedLogPath) return resolvedLogPath

  let baseDir = path.join(os.tmpdir(), 'omega-engineers-logs')
  try {
    const electron = require('electron')
    if (electron && electron.app && typeof electron.app.getPath === 'function') {
      baseDir = path.join(electron.app.getPath('userData'), 'logs')
    }
  } catch (_) {}

  resolvedLogPath = path.join(baseDir, 'app.log')
  return resolvedLogPath
}

const writeLog = (level, message, meta = null) => {
  try {
    const logPath = getLogFilePath()
    fs.mkdirSync(path.dirname(logPath), { recursive: true })
    const timestamp = new Date().toISOString()
    let extra = ''
    if (meta instanceof Error) {
      extra = ` | ${meta.stack || meta.message}`
    } else if (meta !== null && meta !== undefined) {
      try {
        extra = ` | ${typeof meta === 'string' ? meta : JSON.stringify(meta)}`
      } catch (_) {
        extra = ` | ${String(meta)}`
      }
    }
    fs.appendFileSync(logPath, `[${timestamp}] [${level}] ${message}${extra}\n`, 'utf8')
  } catch (_) {
    // Logging must never crash the main process
  }
}

module.exports = {
  getLogFilePath,
  info: (msg, meta) => writeLog('INFO', msg, meta),
  warn: (msg, meta) => writeLog('WARN', msg, meta),
  error: (msg, meta) => writeLog('ERROR', msg, meta)
}
