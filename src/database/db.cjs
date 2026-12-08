const path = require('path')
const fs = require('fs')
const crypto = require('crypto')
const Database = require('better-sqlite3-multiple-ciphers')
const { normalizeSriLankanPhone } = require('../main/utils/phoneUtils.cjs')
const keyManager = require('../main/services/keyManager.cjs')

const SQLITE_PLAINTEXT_HEADER = Buffer.from('SQLite format 3\0', 'utf8')

let dbInstance = null
let currentDbPath = null
let lastMigrationInfo = null

const isPlaintextSqliteFile = (filePath) => {
  if (!filePath || filePath === ':memory:' || !fs.existsSync(filePath)) return false
  const stat = fs.statSync(filePath)
  if (stat.size < 16) return false
  const fd = fs.openSync(filePath, 'r')
  try {
    const buf = Buffer.alloc(16)
    fs.readSync(fd, buf, 0, 16, 0)
    return buf.equals(SQLITE_PLAINTEXT_HEADER)
  } finally {
    fs.closeSync(fd)
  }
}

const applyEncryptionPragmas = (db, dekHex, rekeyMode = false) => {
  const cleanHex = keyManager.validateDekHex(dekHex)
  db.pragma(`cipher = '${keyManager.CIPHER_NAME}'`)
  if (rekeyMode) {
    db.pragma(`rekey = "x'${cleanHex}'"`)
  } else {
    db.pragma(`key = "x'${cleanHex}'"`)
  }
}

const getDbPath = () => {
  if (currentDbPath) return currentDbPath
  let userDataDir
  if (process.versions && process.versions.electron) {
    try {
      const { app } = require('electron')
      userDataDir = app.getPath('userData')
    } catch (_) {
      userDataDir = path.join(process.cwd(), '.local_data')
    }
  } else {
    userDataDir = path.join(process.cwd(), '.local_data')
  }
  const dataDir = path.join(userDataDir, 'data')
  fs.mkdirSync(dataDir, { recursive: true })
  currentDbPath = path.join(dataDir, 'omega_service_station.db')
  return currentDbPath
}

const getCurrentDbDir = () => {
  const p = getDbPath()
  return p === ':memory:' ? null : path.dirname(p)
}

const setCustomDbPath = (customPath) => {
  if (dbInstance) {
    try {
      dbInstance.close()
    } catch (_) {}
    dbInstance = null
  }
  currentDbPath = customPath
}

const getDb = () => {
  if (dbInstance && dbInstance.open) return dbInstance
  return initDb()
}

const getTableRowCounts = (db, tables) => {
  const counts = {}
  const existing = new Set(
    db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map((r) => r.name)
  )
  for (const t of tables) {
    if (existing.has(t)) {
      const row = db.prepare(`SELECT COUNT(*) AS cnt FROM ${t}`).get()
      counts[t] = row ? row.cnt : 0
    }
  }
  return counts
}

const migratePlaintextDatabase = (dbPath, dekHex) => {
  const encTmpPath = `${dbPath}.enc.tmp`
  const rollbackPath = `${dbPath}.plain.bak`

  if (fs.existsSync(encTmpPath)) fs.unlinkSync(encTmpPath)
  if (fs.existsSync(rollbackPath)) fs.unlinkSync(rollbackPath)

  const tablesToVerify = ['users', 'customers', 'vehicles', 'job_cards', 'invoices', 'payments', 'audit_log']
  let baselineCounts = {}

  // Flush any pending WAL frames cleanly into the plaintext file before copying
  let plainDb = null
  try {
    plainDb = new Database(dbPath)
    try {
      plainDb.pragma('wal_checkpoint(TRUNCATE)')
    } catch (_) {}
    baselineCounts = getTableRowCounts(plainDb, tablesToVerify)
  } finally {
    if (plainDb) {
      try {
        plainDb.close()
      } catch (_) {}
    }
  }

  fs.copyFileSync(dbPath, encTmpPath)

  let rekeyDb = null
  try {
    rekeyDb = new Database(encTmpPath)
    applyEncryptionPragmas(rekeyDb, dekHex, true)
    rekeyDb.prepare('SELECT count(*) FROM sqlite_master').get()
  } catch (err) {
    if (rekeyDb) try { rekeyDb.close() } catch (_) {}
    if (fs.existsSync(encTmpPath)) try { fs.unlinkSync(encTmpPath) } catch (_) {}
    throw new Error(`Failed to encrypt existing database: ${err.message}`)
  }
  rekeyDb.close()

  if (isPlaintextSqliteFile(encTmpPath)) {
    fs.unlinkSync(encTmpPath)
    throw new Error('Encrypted migration verification failed: output still has plaintext SQLite header.')
  }

  // Verify the encrypted clone opens cleanly, passes integrity_check, and preserves all row counts
  let verifyDb = null
  try {
    verifyDb = new Database(encTmpPath, { readonly: true })
    applyEncryptionPragmas(verifyDb, dekHex, false)
    const check = verifyDb.prepare('PRAGMA integrity_check').get()
    if (!check || String(check.integrity_check).toLowerCase() !== 'ok') {
      throw new Error('Encrypted copy failed SQLite integrity_check.')
    }
    const encryptedCounts = getTableRowCounts(verifyDb, tablesToVerify)
    for (const [tbl, expectedCount] of Object.entries(baselineCounts)) {
      if (encryptedCounts[tbl] !== expectedCount) {
        throw new Error(`Row count mismatch after encryption in table ${tbl}.`)
      }
    }
  } catch (err) {
    if (verifyDb) try { verifyDb.close() } catch (_) {}
    if (fs.existsSync(encTmpPath)) try { fs.unlinkSync(encTmpPath) } catch (_) {}
    throw err
  }
  verifyDb.close()

  // Atomic swap on disk
  fs.renameSync(dbPath, rollbackPath)
  try {
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(`${dbPath}${suffix}`)) {
        try { fs.unlinkSync(`${dbPath}${suffix}`) } catch (_) {}
      }
    }
    fs.renameSync(encTmpPath, dbPath)
    try { fs.unlinkSync(rollbackPath) } catch (_) {}
  } catch (err) {
    // Roll back original plaintext file if swap failed
    if (!fs.existsSync(dbPath) && fs.existsSync(rollbackPath)) {
      try { fs.renameSync(rollbackPath, dbPath) } catch (_) {}
    }
    throw err
  }

  return { migrated: true, verifiedTables: Object.keys(baselineCounts).length }
}

const runSchemaMigrations = (db) => {
  // v1 -> v2: ensure tamper-evident hash chain columns exist on audit_log
  const cols = db.prepare('PRAGMA table_info(audit_log)').all().map((c) => c.name)
  if (!cols.includes('prev_hash')) {
    db.exec('ALTER TABLE audit_log ADD COLUMN prev_hash TEXT')
  }
  if (!cols.includes('row_hash')) {
    db.exec('ALTER TABLE audit_log ADD COLUMN row_hash TEXT')
  }

  // Seed system installation timestamp if absent (used as fallback anchor for 7-day weekly backup overdue check)
  db.prepare("INSERT OR IGNORE INTO app_settings (key, value) VALUES ('system_installed_at', ?)").run(
    new Date().toISOString()
  )

  db.prepare(
    "INSERT INTO app_meta (key, value) VALUES ('schema_version', '2') ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run()
}

const initDb = (overridePath = null) => {
  if (overridePath) {
    currentDbPath = overridePath
  }
  const dbPath = overridePath || getDbPath()
  const isMemory = dbPath === ':memory:'
  const dbDir = isMemory ? null : path.dirname(dbPath)

  if (dbDir) {
    fs.mkdirSync(dbDir, { recursive: true })
  }

  const dekHex = isMemory
    ? crypto.randomBytes(32).toString('hex')
    : keyManager.ensureKeystore(dbDir).dekHex

  let migratedFromPlaintext = false
  if (!isMemory && isPlaintextSqliteFile(dbPath)) {
    const res = migratePlaintextDatabase(dbPath, dekHex)
    migratedFromPlaintext = res.migrated
    lastMigrationInfo = {
      migratedAt: new Date().toISOString(),
      dbPath
    }
  }

  dbInstance = new Database(dbPath)
  applyEncryptionPragmas(dbInstance, dekHex, false)

  // Verify the key works immediately before executing schema SQL
  try {
    dbInstance.prepare('SELECT count(*) AS cnt FROM sqlite_master').get()
  } catch (err) {
    try { dbInstance.close() } catch (_) {}
    dbInstance = null
    throw new Error(`Unable to unlock encrypted database: ${err.message}`)
  }

  dbInstance.pragma('foreign_keys = ON')
  dbInstance.pragma('journal_mode = WAL')
  dbInstance.pragma('busy_timeout = 5000')

  // Register deterministic phone normalization function for duplicate detection & search
  dbInstance.function('normalize_phone', { deterministic: true }, (val) => {
    if (val === null || val === undefined) return ''
    return normalizeSriLankanPhone(String(val)) || ''
  })

  const schemaPath = path.join(__dirname, 'schema.sql')
  const seedPath = path.join(__dirname, 'seed.sql')

  if (fs.existsSync(schemaPath)) {
    const schemaSql = fs.readFileSync(schemaPath, 'utf8')
    dbInstance.exec(schemaSql)
  }

  if (fs.existsSync(seedPath)) {
    const seedSql = fs.readFileSync(seedPath, 'utf8')
    dbInstance.exec(seedSql)
  }

  runSchemaMigrations(dbInstance)

  if (migratedFromPlaintext) {
    try {
      const { logAudit } = require('../main/utils/auditUtils.cjs')
      logAudit({
        userId: null,
        action: 'db_encrypted_migration',
        entityType: 'database',
        entityId: 'primary',
        details: {
          cipher: keyManager.CIPHER_NAME,
          note: 'Legacy plaintext SQLite database automatically migrated to encrypted storage.'
        }
      })
    } catch (_) {}
  }

  return dbInstance
}

const closeDb = () => {
  if (dbInstance && dbInstance.open) {
    try {
      dbInstance.pragma('wal_checkpoint(TRUNCATE)')
    } catch (_) {}
    try {
      dbInstance.close()
    } catch (_) {}
    dbInstance = null
  }
  keyManager.clearMemoryCache()
}

const getLastMigrationInfo = () => lastMigrationInfo

const queryAll = (sql, params = []) => {
  const db = getDb()
  const stmt = db.prepare(sql)
  return stmt.all(params)
}

const queryOne = (sql, params = []) => {
  const db = getDb()
  const stmt = db.prepare(sql)
  return stmt.get(params)
}

const runSql = (sql, params = []) => {
  const db = getDb()
  const stmt = db.prepare(sql)
  return stmt.run(params)
}

const runTransaction = (fn) => {
  const db = getDb()
  const trx = db.transaction(fn)
  return trx()
}

module.exports = {
  getDb,
  initDb,
  closeDb,
  getDbPath,
  getCurrentDbDir,
  setCustomDbPath,
  isPlaintextSqliteFile,
  applyEncryptionPragmas,
  getLastMigrationInfo,
  queryAll,
  queryOne,
  runSql,
  runTransaction
}
