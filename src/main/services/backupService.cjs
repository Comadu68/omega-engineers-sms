const path = require('path')
const fs = require('fs')
const os = require('os')
const { execFileSync } = require('child_process')
const Database = require('better-sqlite3')
const dbHelper = require('../../database/db.cjs')
const { logAudit } = require('../utils/auditLog.cjs')

const BACKUP_ID_RE = /^omega_backup_[A-Za-z0-9._-]+\.db$/
const MAX_AUTO_BACKUPS = 30
const securedBackupDirs = new Set()

const applyOwnerOnlyAcl = (dirPath) => {
  if (process.platform !== 'win32' || securedBackupDirs.has(dirPath)) return
  securedBackupDirs.add(dirPath)
  try {
    const username = os.userInfo().username
    if (!username) return
    const principal = process.env.USERDOMAIN ? `${process.env.USERDOMAIN}\\${username}` : username
    execFileSync(
      'icacls',
      [dirPath, '/inheritance:r', '/grant:r', `${principal}:(OI)(CI)F`, '/grant:r', 'SYSTEM:(OI)(CI)F'],
      { stdio: 'ignore', windowsHide: true }
    )
    fs.readdirSync(dirPath)
  } catch (_) {
    try {
      execFileSync('icacls', [dirPath, '/reset'], { stdio: 'ignore', windowsHide: true })
    } catch (_) {}
  }
}

const getBackupDir = () => {
  let backupDir
  if (process.env.OMEGA_BACKUP_DIR) {
    backupDir = path.resolve(process.env.OMEGA_BACKUP_DIR)
  } else {
    let docDir
    if (process.versions && process.versions.electron) {
      try {
        const { app } = require('electron')
        docDir = app.getPath('documents')
      } catch (_) {
        docDir = path.join(os.homedir(), 'Documents')
      }
    } else {
      docDir = path.join(os.homedir(), 'Documents')
    }
    backupDir = path.join(docDir, 'Omega Engineers Backups')
  }

  fs.mkdirSync(backupDir, { recursive: true })
  applyOwnerOnlyAcl(backupDir)
  return backupDir
}

const pruneOldBackups = (backupDir, keepCount = MAX_AUTO_BACKUPS) => {
  try {
    const files = fs.readdirSync(backupDir)
      .filter((f) => BACKUP_ID_RE.test(f))
      .map((f) => {
        const fullPath = path.join(backupDir, f)
        const stat = fs.statSync(fullPath)
        return { fileName: f, fullPath, mtimeMs: stat.mtimeMs }
      })
      .sort((a, b) => b.mtimeMs - a.mtimeMs)

    if (files.length > keepCount) {
      for (const oldFile of files.slice(keepCount)) {
        try {
          fs.unlinkSync(oldFile.fullPath)
        } catch (_) {}
      }
    }
  } catch (_) {}
}

const createBackup = ({ callerUserId = null } = {}) => {
  const backupDir = getBackupDir()
  const now = new Date()
  let fileName = `omega_backup_${now.getTime()}.db`
  let destPath = path.join(backupDir, fileName)
  let suffix = 1
  while (fs.existsSync(destPath)) {
    fileName = `omega_backup_${now.getTime()}_${suffix++}.db`
    destPath = path.join(backupDir, fileName)
  }

  const currentDbPath = dbHelper.getDbPath()
  if (!fs.existsSync(currentDbPath)) {
    throw new Error('Current database file does not exist.')
  }

  // Force checkpoint to flush WAL
  const db = dbHelper.getDb()
  try {
    db.pragma('wal_checkpoint(TRUNCATE)')
  } catch (_) {}

  fs.copyFileSync(currentDbPath, destPath)
  const stat = fs.statSync(destPath)

  pruneOldBackups(backupDir, MAX_AUTO_BACKUPS)

  try {
    logAudit({
      userId: callerUserId,
      action: 'create_backup',
      entityType: 'backup',
      entityId: fileName,
      details: { fileName, sizeBytes: stat.size }
    })
  } catch (_) {}

  return {
    success: true,
    id: fileName,
    backupPath: destPath,
    fileName,
    sizeBytes: stat.size,
    createdAt: now.toISOString()
  }
}

const listBackups = () => {
  const backupDir = getBackupDir()
  if (!fs.existsSync(backupDir)) return []

  const files = fs.readdirSync(backupDir)
  const backups = []

  for (const f of files) {
    if (BACKUP_ID_RE.test(f)) {
      const fullPath = path.join(backupDir, f)
      try {
        const stat = fs.statSync(fullPath)
        backups.push({
          id: f,
          fileName: f,
          sizeBytes: stat.size,
          createdAt: stat.mtime.toISOString()
        })
      } catch (_) {}
    }
  }

  return backups.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
}

const resolveBackupTarget = (target) => {
  if (typeof target !== 'string' || !target.trim()) {
    throw new Error('Invalid backup target.')
  }
  const trimmed = target.trim()
  if (BACKUP_ID_RE.test(trimmed)) {
    return path.join(getBackupDir(), trimmed)
  }
  if (path.isAbsolute(trimmed)) {
    return trimmed
  }
  throw new Error('Invalid backup id or file path.')
}

const restoreBackup = (target, { callerUserId = null } = {}) => {
  const backupFilePath = resolveBackupTarget(target)
  if (!fs.existsSync(backupFilePath)) {
    throw new Error('Selected backup file does not exist.')
  }

  let currentSchemaVersion = null
  try {
    const liveMeta = dbHelper.queryOne("SELECT value FROM app_meta WHERE key = 'schema_version'")
    if (liveMeta && liveMeta.value !== undefined) {
      currentSchemaVersion = String(liveMeta.value)
    }
  } catch (_) {}

  // 1. Validate the backup file is a readable SQLite DB with matching schema metadata
  let testDb
  try {
    testDb = new Database(backupFilePath, { readonly: true })
    const meta = testDb.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()
    if (!meta) {
      throw new Error('Invalid backup file: missing Omega schema metadata.')
    }
    if (currentSchemaVersion && String(meta.value) !== currentSchemaVersion) {
      throw new Error(`Incompatible backup schema version (${meta.value}; expected ${currentSchemaVersion}).`)
    }
    testDb.close()
    testDb = null
  } catch (err) {
    if (testDb) try { testDb.close() } catch (_) {}
    throw new Error(`Failed to validate backup file: ${err.message}`)
  }

  // 2. Create safety backup of current live DB before replacing
  const backupDir = getBackupDir()
  const safetyName = `omega_prerestore_safety_${Date.now()}.db`
  const safetyPath = path.join(backupDir, safetyName)
  const currentDbPath = dbHelper.getDbPath()

  if (fs.existsSync(currentDbPath)) {
    try {
      const liveDb = dbHelper.getDb()
      liveDb.pragma('wal_checkpoint(TRUNCATE)')
    } catch (_) {}
    fs.copyFileSync(currentDbPath, safetyPath)
  }

  // 3. Close, replace, clean WAL/SHM, and reinitialize inside try/finally
  let restored = false
  dbHelper.closeDb()
  try {
    fs.copyFileSync(backupFilePath, currentDbPath)

    const walPath = `${currentDbPath}-wal`
    const shmPath = `${currentDbPath}-shm`
    if (fs.existsSync(walPath)) try { fs.unlinkSync(walPath) } catch (_) {}
    if (fs.existsSync(shmPath)) try { fs.unlinkSync(shmPath) } catch (_) {}

    const newDb = dbHelper.initDb()
    const check = newDb.prepare('PRAGMA integrity_check').get()
    const integrityOk = check && (check.integrity_check === 'ok' || check.integrity_check === 'OK')
    if (!integrityOk) {
      throw new Error('Restored database failed integrity check.')
    }

    restored = true
    try {
      logAudit({
        userId: callerUserId,
        action: 'restore_backup',
        entityType: 'backup',
        entityId: path.basename(backupFilePath),
        details: { restoredFrom: path.basename(backupFilePath) }
      })
    } catch (_) {}

    return {
      success: true,
      integrityOk,
      restoredFrom: path.basename(backupFilePath),
      safetyBackupPath: safetyPath
    }
  } finally {
    if (!restored) {
      try {
        if (fs.existsSync(safetyPath)) {
          fs.copyFileSync(safetyPath, currentDbPath)
        }
      } catch (_) {}
      try {
        dbHelper.initDb()
      } catch (_) {}
    }
  }
}

const openBackupFolder = () => {
  const backupDir = getBackupDir()
  try {
    const { shell } = require('electron')
    shell.openPath(backupDir)
  } catch (_) {
    const { exec } = require('child_process')
    if (process.platform === 'win32') {
      exec(`explorer.exe "${backupDir}"`)
    }
  }
  return { path: backupDir }
}

module.exports = {
  createBackup,
  listBackups,
  restoreBackup,
  openBackupFolder,
  getBackupDir
}
