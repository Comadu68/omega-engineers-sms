const fs = require('fs')
const path = require('path')
const os = require('os')
const assert = require('assert')
const Database = require('better-sqlite3-multiple-ciphers')

const dbHelper = require('../src/database/db.cjs')
const keyManager = require('../src/main/services/keyManager.cjs')
const obakFormat = require('../src/main/services/obakFormat.cjs')
const backupService = require('../src/main/services/backupService.cjs')
const authService = require('../src/main/services/authService.cjs')
const customerService = require('../src/main/services/customerService.cjs')
const auditUtils = require('../src/main/utils/auditUtils.cjs')

async function runTests() {
  console.log('======================================================================')
  console.log('--- STARTING DB ENCRYPTION, MIGRATION & .OBAK RECOVERY TESTS ---')
  console.log('======================================================================')

  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omega_enc_test_'))

  try {
    // Test 1: Fresh database is encrypted at rest and rejects wrong keys
    const freshDir = path.join(rootTmp, 'fresh')
    fs.mkdirSync(freshDir, { recursive: true })
    const freshDbPath = path.join(freshDir, 'omega_service_station.db')

    dbHelper.setCustomDbPath(freshDbPath)
    dbHelper.initDb(freshDbPath)
    authService.setupAdmin({ username: 'owner1', password: 'StrongPassword1!', displayName: 'Owner 1' })
    customerService.create({ fullName: 'Saman Perera', phone: '0771234567' })
    dbHelper.closeDb()

    assert.strictEqual(
      dbHelper.isPlaintextSqliteFile(freshDbPath),
      false,
      'Encrypted DB file must NOT begin with plaintext SQLite header'
    )

    assert.throws(() => {
      const badDb = new Database(freshDbPath, { readonly: true })
      try {
        badDb.pragma("cipher = 'chacha20'")
        badDb.pragma("key = 'totally-wrong-key'")
        badDb.prepare('SELECT count(*) FROM users').get()
      } finally {
        try { badDb.close() } catch (_) {}
      }
    }, /not a database|encrypted|error/i, 'Wrong encryption key must fail to read database')

    // Verify correct DEK decrypts & preserves data
    const dekHex = keyManager.getDekHex(freshDir)
    const rawCheck = new Database(freshDbPath, { readonly: true })
    dbHelper.applyEncryptionPragmas(rawCheck, dekHex, false)
    assert.strictEqual(rawCheck.prepare('SELECT COUNT(*) AS c FROM customers').get().c, 1)
    rawCheck.close()
    console.log('✓ Test 1: Fresh DB encryption & wrong-key rejection passed.')

    // Test 2: Plaintext v1 SQLite database auto-migrates atomically to encrypted v2
    const legacyDir = path.join(rootTmp, 'legacy')
    fs.mkdirSync(legacyDir, { recursive: true })
    const legacyDbPath = path.join(legacyDir, 'omega_service_station.db')
    const schemaSql = fs.readFileSync(path.join(__dirname, '..', 'src', 'database', 'schema.sql'), 'utf8')

    const plainDb = new Database(legacyDbPath)
    plainDb.exec(schemaSql.replace("'schema_version', '2'", "'schema_version', '1'"))
    plainDb.exec("INSERT INTO users (username, password_hash, display_name, role) VALUES ('legacy_admin', 'salt:hash', 'Legacy Owner', 'admin_owner')")
    plainDb.exec("INSERT INTO customers (full_name, phone) VALUES ('Nimal Silva', '0779876543')")
    plainDb.exec("INSERT INTO audit_log (user_id, action, entity_type, entity_id) VALUES (1, 'legacy_action', 'users', '1')")
    plainDb.close()

    assert.strictEqual(dbHelper.isPlaintextSqliteFile(legacyDbPath), true)

    dbHelper.setCustomDbPath(legacyDbPath)
    dbHelper.initDb(legacyDbPath)

    assert.strictEqual(dbHelper.isPlaintextSqliteFile(legacyDbPath), false, 'Legacy DB must be encrypted after initDb')
    assert.strictEqual(dbHelper.queryOne('SELECT COUNT(*) AS c FROM customers').c, 1, 'Customers preserved across migration')
    assert.strictEqual(dbHelper.queryOne("SELECT value FROM app_meta WHERE key = 'schema_version'").value, '2')

    const legacyKeyStatus = keyManager.getKeystoreStatus(legacyDir)
    assert.strictEqual(legacyKeyStatus.recoveryKeyAcknowledged, false, 'Migrated DB must prompt Admin to confirm Recovery Key')

    const chainCheck = auditUtils.verifyAuditChain()
    assert.strictEqual(chainCheck.valid, true, 'Audit chain must verify after legacy migration')
    assert.strictEqual(chainCheck.legacyUnchainedCount, 1)
    assert.ok(chainCheck.chainedRows >= 1, 'Migration event must start cryptographic chain')
    dbHelper.closeDb()
    console.log('✓ Test 2: Atomic plaintext v1 -> encrypted v2 migration passed.')

    // Test 3: Recovery Key normalization & scrypt + AES-256-GCM wrap/unwrap round-trip
    const genKey = keyManager.generateRecoveryKey()
    assert.ok(/^OMEGA-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{5}-[0-9A-Z]{6}$/.test(genKey))
    const messyInput = `  ${genKey.slice(6).toLowerCase().replace(/-/g, ' ')}  `
    assert.strictEqual(keyManager.normalizeRecoveryKey(messyInput), genKey)

    const sampleDek = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef'
    const env = keyManager.wrapDekWithRecoveryKey(sampleDek, genKey)
    assert.strictEqual(keyManager.unwrapDekWithRecoveryKey(messyInput, env), sampleDek)
    assert.throws(() => keyManager.unwrapDekWithRecoveryKey(keyManager.generateRecoveryKey(), env), /Invalid Recovery Key/i)
    console.log('✓ Test 3: Recovery Key normalization & cryptographic envelope passed.')

    // Test 4: .obak creation, SHA-256 tamper detection, and Cross-PC disaster recovery
    const pcADir = path.join(rootTmp, 'pc_a')
    const pcBDir = path.join(rootTmp, 'pc_b')
    const backupOutDir = path.join(rootTmp, 'backups')
    fs.mkdirSync(pcADir, { recursive: true })
    fs.mkdirSync(pcBDir, { recursive: true })
    fs.mkdirSync(backupOutDir, { recursive: true })

    const pcADbPath = path.join(pcADir, 'omega_service_station.db')
    dbHelper.setCustomDbPath(pcADbPath)
    dbHelper.initDb(pcADbPath)
    authService.setupAdmin({ username: 'pc_a_owner', password: 'PcAPassword123!', displayName: 'PC A Owner' })
    customerService.create({ fullName: 'Cross PC Customer', phone: '0712223344' })
    const pcARecoveryKey = keyManager.revealRecoveryKey(pcADir)

    const obakRes = backupService.createBackup({ type: 'manual', targetDir: backupOutDir })
    assert.strictEqual(obakRes.format, 'obak')
    assert.strictEqual(obakFormat.isObakFile(obakRes.backupPath), true)
    assert.strictEqual(dbHelper.isPlaintextSqliteFile(obakRes.backupPath), false)

    // Mutate 1 byte in a copy of .obak -> must fail SHA-256 checksum check
    const tamperedObak = path.join(rootTmp, 'tampered.obak')
    fs.copyFileSync(obakRes.backupPath, tamperedObak)
    const buf = fs.readFileSync(tamperedObak)
    buf[buf.length - 10] ^= 0xff
    fs.writeFileSync(tamperedObak, buf)

    assert.throws(
      () => backupService.restoreBackup({ filePath: tamperedObak }),
      /SHA-256 checksum mismatch/i,
      'Tampered .obak file must be rejected'
    )
    assert.strictEqual(dbHelper.queryOne('SELECT COUNT(*) AS c FROM customers').c, 1, 'Failed restore must leave live DB untouched')
    dbHelper.closeDb()

    // Initialize brand-new PC B with different DEK/keystore
    const pcBDbPath = path.join(pcBDir, 'omega_service_station.db')
    dbHelper.setCustomDbPath(pcBDbPath)
    dbHelper.initDb(pcBDbPath)
    authService.setupAdmin({ username: 'pc_b_temp', password: 'PcBPassword123!', displayName: 'PC B Temp' })

    // Attempting restore of PC A backup on PC B without recovery key throws RECOVERY_KEY_REQUIRED
    let sawKeyRequired = false
    try {
      backupService.restoreBackup({ filePath: obakRes.backupPath })
    } catch (err) {
      if (err.code === 'RECOVERY_KEY_REQUIRED') sawKeyRequired = true
    }
    assert.strictEqual(sawKeyRequired, true, 'Cross-PC restore without Recovery Key must require key')

    // Supplying PC A Recovery Key decrypts, restores, and re-wraps DEK into PC B keystore
    const crossRestore = backupService.restoreBackup({
      filePath: obakRes.backupPath,
      recoveryKey: pcARecoveryKey
    })
    assert.strictEqual(crossRestore.success, true)
    assert.strictEqual(crossRestore.integrityOk, true)
    assert.strictEqual(crossRestore.usedForeignRecoveryKey, true)
    assert.strictEqual(
      dbHelper.queryOne("SELECT full_name FROM customers WHERE phone = '0712223344'").full_name,
      'Cross PC Customer',
      'Cross-PC restored data must match PC A'
    )

    // Close and re-open PC B without Recovery Key to prove DPAPI keystore now unlocks automatically
    dbHelper.closeDb()
    dbHelper.initDb(pcBDbPath)
    assert.strictEqual(
      dbHelper.queryOne("SELECT username FROM users WHERE username = 'pc_a_owner'").username,
      'pc_a_owner'
    )
    console.log('✓ Test 4: .obak integrity verification & cross-PC Recovery Key disaster recovery passed.')

    // Test 5: Legacy unencrypted .db restore requires explicit allowLegacyPlaintext and re-encrypts
    const legacyBackupPath = path.join(rootTmp, 'old_unencrypted_backup.db')
    const lb = new Database(legacyBackupPath)
    lb.exec(schemaSql)
    lb.exec("INSERT INTO customers (full_name, phone) VALUES ('Restored Legacy Customer', '0765554444')")
    lb.close()

    let sawLegacyCode = false
    try {
      backupService.restoreBackup({ filePath: legacyBackupPath, allowLegacyPlaintext: false })
    } catch (err) {
      if (err.code === 'LEGACY_PLAINTEXT_BACKUP') sawLegacyCode = true
    }
    assert.strictEqual(sawLegacyCode, true, 'Legacy plaintext restore must require explicit confirmation flag')

    const legacyRestoreRes = backupService.restoreBackup({ filePath: legacyBackupPath, allowLegacyPlaintext: true })
    assert.strictEqual(legacyRestoreRes.success, true)
    assert.strictEqual(legacyRestoreRes.restoredFormat, 'legacy_plaintext_reencrypted')
    assert.strictEqual(dbHelper.isPlaintextSqliteFile(pcBDbPath), false, 'Restored DB must be encrypted on disk')
    assert.strictEqual(
      dbHelper.queryOne("SELECT full_name FROM customers WHERE phone = '0765554444'").full_name,
      'Restored Legacy Customer'
    )
    dbHelper.closeDb()
    console.log('✓ Test 5: Legacy unencrypted .db restore warning & auto-encryption passed.')

    console.log('======================================================================')
    console.log('ALL DB ENCRYPTION, MIGRATION & .OBAK RECOVERY TESTS PASSED!')
    console.log('======================================================================')
  } finally {
    dbHelper.closeDb()
    fs.rmSync(rootTmp, { recursive: true, force: true })
  }
}

runTests().catch((err) => {
  console.error('ENCRYPTION/RECOVERY TEST FAILED:', err)
  process.exit(1)
})
