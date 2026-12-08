const path = require('path')
const fs = require('fs')
const os = require('os')
const Database = require('better-sqlite3-multiple-ciphers')
const dbHelper = require('../../database/db.cjs')
const keyManager = require('./keyManager.cjs')
const obakFormat = require('./obakFormat.cjs')
const storageInspector = require('./storageInspector.cjs')
const settingsService = require('./settingsService.cjs')
const { logAudit, verifyAuditChain } = require('../utils/auditUtils.cjs')

const AUTO_BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000
const AUTO_BACKUP_OVERDUE_MS = 26 * 60 * 60 * 1000
const WEEKLY_EXTERNAL_BACKUP_MS = 7 * 24 * 60 * 60 * 1000
const DEFAULT_RETENTION_COUNT = 30
const MIN_FREE_SPACE_FLOOR_BYTES = 50 * 1024 * 1024 // 50 MB minimum

const getAppVersion = () => {
  try {
    if (process.versions && process.versions.electron) {
      return require('electron').app.getVersion()
    }
  } catch (_) {}
  try {
    return require('../../../package.json').version || '0.1.0'
  } catch (_) {
    return '0.1.0'
  }
}

const getDefaultFallbackBackupDir = () => {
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
  const backupDir = path.join(docDir, 'Omega Engineers Backups')
  fs.mkdirSync(backupDir, { recursive: true })
  return backupDir
}

const getAutoBackupDir = () => {
  const configured = settingsService.get('auto_backup_dir')
  if (typeof configured === 'string' && configured.trim()) {
    return path.resolve(configured.trim())
  }
  return ''
}

const getBackupDir = () => {
  const autoDir = getAutoBackupDir()
  if (autoDir) {
    fs.mkdirSync(autoDir, { recursive: true })
    return autoDir
  }
  return getDefaultFallbackBackupDir()
}

const getSafetyBackupDir = () => {
  const dbDir = dbHelper.getCurrentDbDir()
  if (dbDir) {
    const dir = path.join(dbDir, 'safety_backups')
    fs.mkdirSync(dir, { recursive: true })
    return dir
  }
  return getDefaultFallbackBackupDir()
}

const getRetentionCount = () => {
  const raw = Number(settingsService.get('auto_backup_retention'))
  if (Number.isInteger(raw) && raw >= 3 && raw <= 365) return raw
  return DEFAULT_RETENTION_COUNT
}

const assertEnoughFreeSpace = (targetDir, currentDbPath) => {
  const dbStat = fs.statSync(currentDbPath)
  const requiredBytes = Math.max(Math.ceil(dbStat.size * 2.5), MIN_FREE_SPACE_FLOOR_BYTES)
  const freeBytes = storageInspector.checkFreeSpace(targetDir)
  if (freeBytes !== null && freeBytes < requiredBytes) {
    const needMb = Math.ceil(requiredBytes / (1024 * 1024))
    const availMb = Math.floor(freeBytes / (1024 * 1024))
    throw new Error(
      `Insufficient disk space in "${targetDir}" (${availMb} MB available, at least ${needMb} MB required for safe backup).`
    )
  }
}

const verifyEncryptedSqliteFile = (sqliteFilePath, dekHex) => {
  let checkDb = null
  try {
    checkDb = new Database(sqliteFilePath, { readonly: true })
    dbHelper.applyEncryptionPragmas(checkDb, dekHex, false)
    const meta = checkDb.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()
    if (!meta || !meta.value) {
      throw new Error('Snapshot is missing Omega schema_version metadata.')
    }
    const integrity = checkDb.prepare('PRAGMA integrity_check').get()
    const ok = integrity && String(integrity.integrity_check).toLowerCase() === 'ok'
    if (!ok) {
      throw new Error('Snapshot failed SQLite PRAGMA integrity_check.')
    }
    return { schemaVersion: String(meta.value), integrityOk: true }
  } finally {
    if (checkDb) {
      try { checkDb.close() } catch (_) {}
    }
  }
}

const pruneOldAutoBackups = (autoDir, keepCount) => {
  if (!autoDir || !fs.existsSync(autoDir)) return 0
  const entries = fs
    .readdirSync(autoDir)
    .filter((name) => /^omega_auto_.*\.(obak|db)$/i.test(name))
    .map((name) => {
      const fullPath = path.join(autoDir, name)
      try {
        const stat = fs.statSync(fullPath)
        return { name, fullPath, mtimeMs: stat.mtimeMs }
      } catch (_) {
        return null
      }
    })
    .filter(Boolean)
    .sort((a, b) => b.mtimeMs - a.mtimeMs)

  let pruned = 0
  for (let i = keepCount; i < entries.length; i++) {
    try {
      fs.unlinkSync(entries[i].fullPath)
      pruned += 1
    } catch (_) {}
  }
  return pruned
}

const formatTimestampSlug = (date = new Date()) => {
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}_` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  )
}

/**
 * Synchronous encrypted .obak backup creation.
 * Supports type: 'manual' | 'auto' | 'external' | 'safety'
 */
const createBackup = (options = {}) => {
  const type = ['manual', 'auto', 'external', 'safety'].includes(options.type) ? options.type : 'manual'
  const userId = options.userId ?? null

  const currentDbPath = dbHelper.getDbPath()
  if (!currentDbPath || currentDbPath === ':memory:' || !fs.existsSync(currentDbPath)) {
    throw new Error('Current database file does not exist.')
  }

  let destDir = options.targetDir ? path.resolve(String(options.targetDir)) : null
  if (!destDir) {
    if (type === 'auto') {
      destDir = getAutoBackupDir()
      if (!destDir) {
        throw new Error('Auto-backup location is not configured.')
      }
    } else if (type === 'safety') {
      destDir = getSafetyBackupDir()
    } else if (type === 'external') {
      throw new Error('External backup destination folder is required.')
    } else {
      destDir = getBackupDir()
    }
  }

  fs.mkdirSync(destDir, { recursive: true })
  assertEnoughFreeSpace(destDir, currentDbPath)

  const dbDir = path.dirname(currentDbPath)
  const dekHex = keyManager.getDekHex(dbDir)
  const { cipher, dekFingerprint, recoveryEnvelope } = keyManager.getRecoveryEnvelope(dbDir)

  const now = new Date()
  const prefix =
    type === 'auto'
      ? 'omega_auto'
      : type === 'external'
        ? 'omega_external'
        : type === 'safety'
          ? 'omega_prerestore_safety'
          : 'omega_backup'
  const fileName = `${prefix}_${formatTimestampSlug(now)}_${process.pid}.obak`
  const finalDestPath = path.join(destDir, fileName)

  // Stage VACUUM INTO inside a local secure directory to guarantee zero unencrypted exposure
  const stagingDir = path.join(os.tmpdir(), 'omega_bak_stage')
  fs.mkdirSync(stagingDir, { recursive: true })
  const stageSqlitePath = path.join(stagingDir, `stage_${Date.now()}_${process.pid}.db`)
  if (fs.existsSync(stageSqlitePath)) fs.unlinkSync(stageSqlitePath)

  const db = dbHelper.getDb()
  let schemaVersion = '2'
  try {
    try {
      db.pragma('wal_checkpoint(TRUNCATE)')
    } catch (_) {}

    const escaped = stageSqlitePath.replace(/'/g, "''")
    db.exec(`VACUUM INTO '${escaped}'`)

    if (dbHelper.isPlaintextSqliteFile(stageSqlitePath)) {
      throw new Error('Backup snapshot security check failed: snapshot was not encrypted.')
    }

    const verified = verifyEncryptedSqliteFile(stageSqlitePath, dekHex)
    schemaVersion = verified.schemaVersion

    const packed = obakFormat.packObak(stageSqlitePath, finalDestPath, {
      appVersion: getAppVersion(),
      schemaVersion,
      backupType: type,
      createdAt: now.toISOString(),
      cipher,
      dekFingerprint,
      recoveryEnvelope
    })

    // Immediately verify written .obak digest on destination disk
    obakFormat.inspectObak(finalDestPath, { verifyChecksum: true })

    let prunedCount = 0
    if (type === 'auto') {
      prunedCount = pruneOldAutoBackups(destDir, getRetentionCount())
      settingsService.updateMultiple({
        last_auto_backup_at: now.toISOString(),
        last_auto_backup_error: ''
      })
    } else if (type === 'external') {
      const driveLabel = options.driveLabel || storageInspector.extractDriveLetter(destDir) || destDir
      settingsService.updateMultiple({
        last_external_backup_at: now.toISOString(),
        last_external_backup_drive: driveLabel
      })
    }

    if (type !== 'safety') {
      try {
        logAudit({
          userId,
          action:
            type === 'auto'
              ? 'backup_auto_created'
              : type === 'external'
                ? 'backup_external_created'
                : 'backup_manual_created',
          entityType: 'backup',
          entityId: fileName,
          details: {
            type,
            fileName,
            destinationDir: destDir,
            sizeBytes: packed.fileSizeBytes,
            sha256: packed.header.payloadSha256,
            prunedCount
          }
        })
      } catch (_) {}
    }

    return {
      success: true,
      type,
      format: 'obak',
      backupPath: finalDestPath,
      fileName,
      sizeBytes: packed.fileSizeBytes,
      sha256: packed.header.payloadSha256,
      createdAt: now.toISOString(),
      prunedCount
    }
  } finally {
    if (fs.existsSync(stageSqlitePath)) {
      try { fs.unlinkSync(stageSqlitePath) } catch (_) {}
    }
  }
}

const createExternalBackup = async ({ targetDir, userId = null }) => {
  if (!targetDir || typeof targetDir !== 'string' || !targetDir.trim()) {
    throw new Error('Please choose a destination folder on a connected USB / external drive.')
  }
  const currentDbPath = dbHelper.getDbPath()
  const inspection = await storageInspector.inspectBackupPath(targetDir, currentDbPath, {
    forceRefresh: true,
    checkWritable: true
  })

  if (!inspection.isExternal) {
    throw new Error(
      `Weekly external backups must be written to a verified external / USB drive. "${inspection.driveLetter || targetDir}" is not an external removable drive.`
    )
  }
  if (!inspection.writable) {
    throw new Error(`External drive destination "${inspection.normalizedPath}" is not writable.`)
  }

  const driveLabel = inspection.volumeName
    ? `${inspection.driveLetter} (${inspection.volumeName})`
    : inspection.driveLetter || inspection.normalizedPath

  return {
    ...createBackup({
      type: 'external',
      targetDir: inspection.normalizedPath,
      driveLabel,
      userId
    }),
    storageInspection: inspection
  }
}

const listBackupsInDir = (dirPath, sourceLabel) => {
  if (!dirPath || !fs.existsSync(dirPath)) return []
  const files = fs.readdirSync(dirPath)
  const items = []

  for (const f of files) {
    if (!f.endsWith('.obak') && !f.endsWith('.db')) continue
    const fullPath = path.join(dirPath, f)
    try {
      const stat = fs.statSync(fullPath)
      if (!stat.isFile()) continue
      let format = 'legacy_db'
      let backupType = f.startsWith('omega_auto_')
        ? 'auto'
        : f.startsWith('omega_external_')
          ? 'external'
          : f.startsWith('omega_prerestore_safety_')
            ? 'safety'
            : 'manual'
      let createdAt = stat.mtime.toISOString()
      let sha256 = null
      let dekFingerprint = null

      if (f.endsWith('.obak') && obakFormat.isObakFile(fullPath)) {
        format = 'obak'
        try {
          const { header } = obakFormat.readObakHeaderOnly(fullPath)
          if (header.backupType) backupType = header.backupType
          if (header.createdAt) createdAt = header.createdAt
          sha256 = header.payloadSha256 || null
          dekFingerprint = header.dekFingerprint || null
        } catch (_) {
          format = 'corrupted_obak'
        }
      }

      items.push({
        fileName: f,
        filePath: fullPath,
        sizeBytes: stat.size,
        createdAt,
        format,
        backupType,
        source: sourceLabel,
        sha256,
        dekFingerprint
      })
    } catch (_) {}
  }

  return items
}

const listBackups = () => {
  const seenPaths = new Set()
  const results = []
  const dirsToScan = []

  const autoDir = getAutoBackupDir()
  if (autoDir) dirsToScan.push({ dir: autoDir, label: 'auto_dir' })

  const defaultDir = getDefaultFallbackBackupDir()
  if (!autoDir || path.resolve(defaultDir) !== path.resolve(autoDir)) {
    dirsToScan.push({ dir: defaultDir, label: 'default_dir' })
  }

  for (const { dir, label } of dirsToScan) {
    for (const item of listBackupsInDir(dir, label)) {
      const key = path.resolve(item.filePath).toLowerCase()
      if (!seenPaths.has(key)) {
        seenPaths.add(key)
        results.push(item)
      }
    }
  }

  return results.sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
}

const restoreLegacyPlaintextFile = (plainFilePath, currentDbPath, targetDekHex) => {
  let plainDb = null
  try {
    plainDb = new Database(plainFilePath, { readonly: true })
    const meta = plainDb.prepare("SELECT value FROM app_meta WHERE key = 'schema_version'").get()
    if (!meta) {
      throw new Error('Invalid legacy backup file: missing Omega schema metadata.')
    }
    const check = plainDb.prepare('PRAGMA integrity_check').get()
    if (!check || String(check.integrity_check).toLowerCase() !== 'ok') {
      throw new Error('Legacy backup failed integrity_check.')
    }
  } catch (err) {
    throw new Error(`Failed to validate legacy backup file: ${err.message}`)
  } finally {
    if (plainDb) try { plainDb.close() } catch (_) {}
  }

  // Create safety backup of current DB BEFORE replacing
  const safetyRes = createBackup({ type: 'safety' })

  // Stage an encrypted clone of the legacy plaintext file before touching live DB
  const stagingDir = path.join(os.tmpdir(), 'omega_restore_stage')
  fs.mkdirSync(stagingDir, { recursive: true })
  const rekeyStagePath = path.join(stagingDir, `legacy_rekey_${Date.now()}_${process.pid}.db`)
  fs.copyFileSync(plainFilePath, rekeyStagePath)

  let rekeyDb = null
  try {
    rekeyDb = new Database(rekeyStagePath)
    dbHelper.applyEncryptionPragmas(rekeyDb, targetDekHex, true)
    rekeyDb.prepare('SELECT count(*) FROM sqlite_master').get()
  } finally {
    if (rekeyDb) try { rekeyDb.close() } catch (_) {}
  }

  verifyEncryptedSqliteFile(rekeyStagePath, targetDekHex)

  dbHelper.closeDb()
  try {
    fs.copyFileSync(rekeyStagePath, currentDbPath)
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${currentDbPath}${suffix}`)) {
        try { fs.unlinkSync(`${currentDbPath}${suffix}`) } catch (_) {}
      }
    }
  } finally {
    if (fs.existsSync(rekeyStagePath)) try { fs.unlinkSync(rekeyStagePath) } catch (_) {}
  }

  const newDb = dbHelper.initDb()
  const check = newDb.prepare('PRAGMA integrity_check').get()
  const integrityOk = check && String(check.integrity_check).toLowerCase() === 'ok'

  try {
    logAudit({
      userId: null,
      action: 'db_restored_legacy_plaintext',
      entityType: 'backup',
      entityId: path.basename(plainFilePath),
      details: {
        restoredFrom: plainFilePath,
        safetyBackupPath: safetyRes.backupPath,
        reencrypted: true
      }
    })
  } catch (_) {}

  return {
    success: true,
    integrityOk,
    restoredFormat: 'legacy_plaintext_reencrypted',
    restoredFrom: plainFilePath,
    safetyBackupPath: safetyRes.backupPath
  }
}

/**
 * Restore from an encrypted .obak (same-PC or cross-PC with Recovery Key)
 * OR a legacy plaintext .db (when allowLegacyPlaintext = true).
 */
const restoreBackup = (input) => {
  const opts =
    typeof input === 'string'
      ? { filePath: input, allowLegacyPlaintext: true }
      : input && typeof input === 'object'
        ? input
        : {}

  const backupFilePath = opts.filePath
  if (!backupFilePath || !fs.existsSync(backupFilePath)) {
    throw new Error('Selected backup file does not exist.')
  }

  const currentDbPath = dbHelper.getDbPath()
  const dbDir = path.dirname(currentDbPath)
  const localKeyStatus = keyManager.getKeystoreStatus(dbDir)
  const localDekHex = keyManager.getDekHex(dbDir)

  // Handle legacy plaintext .db backup
  if (dbHelper.isPlaintextSqliteFile(backupFilePath)) {
    if (!opts.allowLegacyPlaintext) {
      const err = new Error('Selected file is an unencrypted legacy .db backup. Explicit confirmation is required to restore and encrypt it.')
      err.code = 'LEGACY_PLAINTEXT_BACKUP'
      throw err
    }
    const res = restoreLegacyPlaintextFile(backupFilePath, currentDbPath, localDekHex)
    return res
  }

  // Handle encrypted .obak container
  if (!obakFormat.isObakFile(backupFilePath)) {
    throw new Error('Unsupported or corrupted backup file format.')
  }

  const stagingDir = path.join(os.tmpdir(), 'omega_restore_stage')
  fs.mkdirSync(stagingDir, { recursive: true })
  const extractedPath = path.join(stagingDir, `restore_${Date.now()}_${process.pid}.db`)

  try {
    const header = obakFormat.extractObakPayload(backupFilePath, extractedPath)

    let targetDekHex = null
    let usedForeignRecoveryKey = false

    if (header.dekFingerprint && localKeyStatus.dekFingerprint && header.dekFingerprint === localKeyStatus.dekFingerprint) {
      targetDekHex = localDekHex
    } else if (opts.recoveryKey) {
      targetDekHex = keyManager.unwrapDekWithRecoveryKey(opts.recoveryKey, header.recoveryEnvelope)
      usedForeignRecoveryKey = true
    } else {
      const err = new Error(
        'This backup was created on another PC or installation. Enter your printed Recovery Key to unlock and restore it.'
      )
      err.code = 'RECOVERY_KEY_REQUIRED'
      throw err
    }

    // Validate decrypted payload integrity BEFORE closing or touching live database
    verifyEncryptedSqliteFile(extractedPath, targetDekHex)

    // Create safety backup of current live DB
    const safetyRes = createBackup({ type: 'safety' })

    // Swap live database atomically
    dbHelper.closeDb()
    fs.copyFileSync(extractedPath, currentDbPath)
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${currentDbPath}${suffix}`)) {
        try { fs.unlinkSync(`${currentDbPath}${suffix}`) } catch (_) {}
      }
    }

    // If restored using foreign Recovery Key, seal restored DEK under THIS machine's DPAPI keystore
    if (usedForeignRecoveryKey) {
      keyManager.installRestoredDek(
        dbDir,
        targetDekHex,
        opts.recoveryKey,
        header.recoveryEnvelope
      )
    }

    const newDb = dbHelper.initDb()
    const check = newDb.prepare('PRAGMA integrity_check').get()
    const integrityOk = check && String(check.integrity_check).toLowerCase() === 'ok'

    try {
      logAudit({
        userId: opts.userId ?? null,
        action: 'db_restored',
        entityType: 'backup',
        entityId: path.basename(backupFilePath),
        details: {
          restoredFrom: backupFilePath,
          safetyBackupPath: safetyRes.backupPath,
          usedForeignRecoveryKey,
          sha256: header.payloadSha256
        }
      })
    } catch (_) {}

    return {
      success: true,
      integrityOk,
      restoredFormat: 'obak',
      usedForeignRecoveryKey,
      restoredFrom: backupFilePath,
      safetyBackupPath: safetyRes.backupPath
    }
  } finally {
    if (fs.existsSync(extractedPath)) {
      try { fs.unlinkSync(extractedPath) } catch (_) {}
    }
  }
}

const setAutoBackupConfig = async ({
  dirPath,
  sameDiskAcknowledged = false,
  retentionCount = DEFAULT_RETENTION_COUNT,
  runImmediateBackup = true,
  userId = null
}) => {
  const currentDbPath = dbHelper.getDbPath()
  const inspection = await storageInspector.inspectBackupPath(dirPath, currentDbPath, {
    forceRefresh: true,
    checkWritable: true
  })

  if (!inspection.writable) {
    throw new Error(`Selected folder "${inspection.normalizedPath}" is not writable. Please choose another folder.`)
  }

  if (inspection.requiresAcknowledgement && !sameDiskAcknowledged) {
    const err = new Error(inspection.warningMessage || 'Please acknowledge the single-disk storage warning to proceed.')
    err.code = 'SAME_DISK_ACK_REQUIRED'
    err.inspection = inspection
    throw err
  }

  fs.mkdirSync(inspection.normalizedPath, { recursive: true })
  const cleanRetention = Math.min(365, Math.max(3, Number(retentionCount) || DEFAULT_RETENTION_COUNT))

  settingsService.updateMultiple({
    auto_backup_dir: inspection.normalizedPath,
    auto_backup_skipped: 'false',
    auto_backup_retention: String(cleanRetention),
    auto_backup_same_disk_ack: String(Boolean(inspection.requiresAcknowledgement && sameDiskAcknowledged)),
    last_auto_backup_error: ''
  })

  logAudit({
    userId,
    action: 'auto_backup_configured',
    entityType: 'settings',
    entityId: 'auto_backup_dir',
    details: {
      dirPath: inspection.normalizedPath,
      driveLetter: inspection.driveLetter,
      diskIndex: inspection.diskIndex,
      riskLevel: inspection.riskLevel,
      sameDiskAcknowledged: Boolean(sameDiskAcknowledged),
      retentionCount: cleanRetention
    }
  })

  let initialBackup = null
  if (runImmediateBackup) {
    initialBackup = createBackup({
      type: 'auto',
      targetDir: inspection.normalizedPath,
      userId
    })
  }

  return {
    success: true,
    inspection,
    initialBackup
  }
}

const skipAutoBackupSetup = ({ userId = null } = {}) => {
  settingsService.updateMultiple({
    auto_backup_skipped: 'true'
  })
  logAudit({
    userId,
    action: 'auto_backup_skipped',
    entityType: 'settings',
    entityId: 'auto_backup_dir',
    details: { skipped: true }
  })
  return { success: true }
}

const isAutoBackupDue = (nowMs = Date.now()) => {
  const autoDir = getAutoBackupDir()
  if (!autoDir) return false
  const lastAtStr = settingsService.get('last_auto_backup_at')
  if (!lastAtStr) return true
  const lastMs = Date.parse(lastAtStr)
  if (!Number.isFinite(lastMs)) return true
  return nowMs - lastMs >= AUTO_BACKUP_INTERVAL_MS
}

const runDueAutoBackupIfNeeded = (nowMs = Date.now()) => {
  const autoDir = getAutoBackupDir()
  if (!autoDir || !isAutoBackupDue(nowMs)) {
    return { ran: false }
  }
  try {
    const res = createBackup({ type: 'auto', targetDir: autoDir })
    return { ran: true, success: true, result: res }
  } catch (err) {
    try {
      settingsService.update('last_auto_backup_error', err.message || 'Auto backup failed.')
      logAudit({
        userId: null,
        action: 'backup_auto_failed',
        entityType: 'backup',
        entityId: 'auto',
        details: { error: err.message }
      })
    } catch (_) {}
    return { ran: true, success: false, error: err.message }
  }
}

const getBackupStatus = async ({ isAdmin = false, nowMs = Date.now() } = {}) => {
  const allSettings = settingsService.getAll()
  const autoDir = allSettings.auto_backup_dir ? path.resolve(allSettings.auto_backup_dir) : ''
  const autoSkipped = allSettings.auto_backup_skipped === 'true'
  const lastAutoAt = allSettings.last_auto_backup_at || null
  const lastAutoError = allSettings.last_auto_backup_error || ''
  const lastExternalAt = allSettings.last_external_backup_at || null
  const lastExternalDrive = allSettings.last_external_backup_drive || null
  const retentionCount = getRetentionCount()
  const systemInstalledAt = allSettings.system_installed_at || null

  const currentDbPath = dbHelper.getDbPath()
  const dbDir = dbHelper.getCurrentDbDir()
  const keyStatus = dbDir ? keyManager.getKeystoreStatus(dbDir) : { initialized: false, recoveryKeyAcknowledged: true }

  let autoDirInspection = null
  if (autoDir && isAdmin) {
    try {
      autoDirInspection = await storageInspector.inspectBackupPath(autoDir, currentDbPath, { checkWritable: false })
    } catch (_) {}
  }

  // Evaluate Weekly External Backup age
  const anchorIso = lastExternalAt || systemInstalledAt
  const anchorMs = anchorIso ? Date.parse(anchorIso) : nowMs
  const elapsedWeeklyMs = Number.isFinite(anchorMs) ? Math.max(0, nowMs - anchorMs) : 0
  const weeklyOverdue = elapsedWeeklyMs >= WEEKLY_EXTERNAL_BACKUP_MS
  const daysSinceExternal = Math.floor(elapsedWeeklyMs / (24 * 60 * 60 * 1000))
  const daysUntilExternalDue = Math.max(0, Math.ceil((WEEKLY_EXTERNAL_BACKUP_MS - elapsedWeeklyMs) / (24 * 60 * 60 * 1000)))

  // Evaluate Auto Backup age
  const lastAutoMs = lastAutoAt ? Date.parse(lastAutoAt) : null
  const autoOverdue = Boolean(autoDir && (!lastAutoMs || nowMs - lastAutoMs >= AUTO_BACKUP_OVERDUE_MS))

  // Evaluate Audit Log Integrity
  let auditChain = { valid: true }
  try {
    auditChain = verifyAuditChain()
  } catch (_) {}

  const alerts = []

  if (!autoDir) {
    alerts.push({
      id: 'AUTO_BACKUP_NOT_CONFIGURED',
      severity: 'critical',
      title: autoSkipped ? 'Auto Backup Was Skipped' : 'Auto Backup Not Configured',
      message: isAdmin
        ? 'No 24-hour automatic backup folder has been selected yet. Choose a backup location to protect workshop data.'
        : '24-hour automatic database backups are not configured. Please notify your Administrator.',
      targetSection: 'auto-backup'
    })
  } else if (lastAutoError) {
    alerts.push({
      id: 'AUTO_BACKUP_FAILED',
      severity: 'critical',
      title: 'Last Automatic Backup Failed',
      message: isAdmin
        ? `Automatic 24h backup failed: ${lastAutoError}`
        : 'The latest scheduled automatic backup failed. Please notify your Administrator.',
      targetSection: 'auto-backup'
    })
  } else if (autoOverdue) {
    alerts.push({
      id: 'AUTO_BACKUP_OVERDUE',
      severity: 'critical',
      title: '24-Hour Auto Backup Overdue',
      message: isAdmin
        ? 'More than 26 hours have passed since the last successful auto-backup.'
        : 'Automatic database backup is overdue. Please notify your Administrator.',
      targetSection: 'auto-backup'
    })
  }

  if (weeklyOverdue) {
    alerts.push({
      id: 'WEEKLY_EXTERNAL_BACKUP_OVERDUE',
      severity: 'critical',
      title: 'Weekly External Drive Backup Due',
      message: isAdmin
        ? lastExternalAt
          ? `Last external USB backup was ${daysSinceExternal} days ago. Connect an external drive and create a backup.`
          : `System has run for ${daysSinceExternal} days with no external USB drive backup yet.`
        : `Weekly external USB drive backup is overdue (${daysSinceExternal} days). Please remind your Administrator to back up to a USB drive.`,
      targetSection: 'external-backup'
    })
  }

  if (isAdmin && keyStatus.initialized && !keyStatus.recoveryKeyAcknowledged) {
    alerts.push({
      id: 'RECOVERY_KEY_UNCONFIRMED',
      severity: 'critical',
      title: 'Save Your Database Recovery Key',
      message:
        'Your database is encrypted. Confirm and store your Recovery Key safely so backups can be restored if this PC fails.',
      targetSection: 'security-encryption'
    })
  }

  if (isAdmin && auditChain.valid === false) {
    alerts.push({
      id: 'AUDIT_CHAIN_BROKEN',
      severity: 'critical',
      title: 'Audit Trail Integrity Warning',
      message: auditChain.reason || 'A tamper-evident audit log verification check failed.',
      targetSection: 'audit-log'
    })
  }

  const baseStatus = {
    criticalCount: alerts.filter((a) => a.severity === 'critical').length,
    alerts,
    autoConfigured: Boolean(autoDir),
    autoSkipped,
    lastAutoAt,
    weeklyOverdue,
    daysSinceExternal,
    daysUntilExternalDue,
    lastExternalAt
  }

  if (!isAdmin) {
    return baseStatus
  }

  return {
    ...baseStatus,
    autoBackupDir: autoDir,
    retentionCount,
    lastAutoError,
    lastExternalDrive,
    autoDirInspection,
    keyStatus,
    auditChain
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
  AUTO_BACKUP_INTERVAL_MS,
  WEEKLY_EXTERNAL_BACKUP_MS,
  DEFAULT_RETENTION_COUNT,
  createBackup,
  createExternalBackup,
  listBackups,
  restoreBackup,
  setAutoBackupConfig,
  skipAutoBackupSetup,
  isAutoBackupDue,
  runDueAutoBackupIfNeeded,
  getBackupStatus,
  openBackupFolder,
  getBackupDir,
  getAutoBackupDir
}
