const { app, BrowserWindow, ipcMain, session } = require('electron')
const path = require('path')
const dbHelper = require('../database/db.cjs')
const { registerAllIpc } = require('./ipc/index.cjs')
const authIpc = require('./ipc/auth.ipc.cjs')
const settingsService = require('./services/settingsService.cjs')
const backupService = require('./services/backupService.cjs')
const backupScheduler = require('./services/backupScheduler.cjs')
const { notifyAlertsUpdated } = require('./ipc/backup.ipc.cjs')
const logger = require('./utils/logger.cjs')

let mainWindow = null

process.on('uncaughtException', (err) => {
  logger.error('Uncaught exception in main process', err)
})

process.on('unhandledRejection', (reason) => {
  logger.error('Unhandled promise rejection in main process', reason instanceof Error ? reason : String(reason))
})

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1180,
    minHeight: 700,
    backgroundColor: '#F6F8FC',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  })

  const webContents = mainWindow.webContents
  const webContentsId = webContents ? webContents.id : null
  if (webContents && typeof webContents.once === 'function') {
    webContents.once('destroyed', () => {
      authIpc.clearSessionForWebContents(webContentsId ?? webContents)
    })
  }
  mainWindow.on('closed', () => {
    authIpc.clearSessionForWebContents(webContentsId ?? webContents)
    mainWindow = null
  })

  // Prevent arbitrary popup windows or external navigation from renderer
  if (webContents) {
    webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    webContents.on('will-navigate', (e) => e.preventDefault())
  }

  mainWindow.removeMenu()

  const devUrl = process.env.VITE_DEV_SERVER_URL
  if (!app.isPackaged && devUrl) {
    const loadDevUrl = () => {
      if (!mainWindow || mainWindow.isDestroyed()) return
      mainWindow.loadURL(devUrl).catch(() => {
        setTimeout(loadDevUrl, 800)
      })
    }
    loadDevUrl()
    mainWindow.webContents.on('did-fail-load', () => {
      setTimeout(() => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          mainWindow.loadURL(devUrl).catch(() => {})
        }
      }, 1000)
    })
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', '..', 'dist', 'index.html'))
  }

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show()
      mainWindow.focus()
    }
  })

  // Fallback to guarantee window is visible on desktop even if ready-to-show event is delayed
  setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show()
      mainWindow.focus()
    }
  }, 1500)
}

function registerBootstrapIpc() {
  ipcMain.handle('app:getVersion', () => app.getVersion())
  ipcMain.handle('app:getUserDataPath', () => app.getPath('userData'))
  ipcMain.handle('db:health', () => {
    try {
      const db = dbHelper.getDb()
      const result = db.prepare('SELECT 1 AS ok').get()
      let schemaVersion = null
      try {
        const metaRow = db.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()
        schemaVersion = metaRow ? metaRow.value : null
      } catch (_) {}
      return { ok: Boolean(result && result.ok === 1), schemaVersion }
    } catch (err) {
      logger.error('Database health check failed', err)
      return { ok: false, schemaVersion: null }
    }
  })
}

const gotSingleInstanceLock = app.requestSingleInstanceLock()
if (!gotSingleInstanceLock) {
  app.quit()
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore()
      mainWindow.focus()
    }
  })

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
    dbHelper.initDb()
    registerBootstrapIpc()
    registerAllIpc()
    backupScheduler.startScheduler(() => notifyAlertsUpdated())
    createWindow()

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow()
    })
  })
}

app.on('window-all-closed', () => {
  backupScheduler.stopScheduler()
  authIpc.clearAllSessions()
  try {
    const autoBackup = settingsService.get('auto_backup_on_exit')
    if (autoBackup === 'true' || autoBackup === true) {
      backupService.createBackup({
        type: backupService.getAutoBackupDir() ? 'auto' : 'manual'
      })
    }
  } catch (_) {}

  dbHelper.closeDb()

  if (process.platform !== 'darwin') {
    app.quit()
  }
})

