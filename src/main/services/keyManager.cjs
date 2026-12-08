const crypto = require('crypto')
const fs = require('fs')
const path = require('path')
const os = require('os')

const CIPHER_NAME = 'chacha20'
const KEYSTORE_FILENAME = 'omega_keystore.json'
const KEYSTORE_VERSION = 1
// Standard Crockford Base32 alphabet (32 unambiguous characters, excludes I, L, O, U)
const RECOVERY_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'
const HEX64_REGEX = /^[0-9a-f]{64}$/i

let cachedKeysByDir = new Map()
let customMachineAdapter = null

const resolveDir = (dbDir) => path.resolve(String(dbDir))

const getKeystorePath = (dbDir) => path.join(resolveDir(dbDir), KEYSTORE_FILENAME)

const setMachineAdapterForTest = (adapter) => {
  customMachineAdapter = adapter || null
  cachedKeysByDir.clear()
}

const validateDekHex = (dekHex) => {
  if (typeof dekHex !== 'string' || !HEX64_REGEX.test(dekHex)) {
    throw new Error('Invalid database encryption key format.')
  }
  return dekHex.toLowerCase()
}

const computeDekFingerprint = (dekHex) => {
  const clean = validateDekHex(dekHex)
  return crypto.createHash('sha256').update(`omega-dek-fp:${clean}`).digest('hex').slice(0, 16)
}

/**
 * Encode 16 random bytes (128 bits) into 26 Crockford Base32 chars:
 * OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX
 */
const generateRecoveryKey = () => {
  const bytes = crypto.randomBytes(16)
  let value = 0n
  for (const b of bytes) {
    value = (value << 8n) | BigInt(b)
  }
  const chars = []
  for (let i = 0; i < 26; i++) {
    const idx = Number(value & 31n)
    chars.unshift(RECOVERY_ALPHABET[idx])
    value >>= 5n
  }
  const body = chars.join('')
  return `OMEGA-${body.slice(0, 5)}-${body.slice(5, 10)}-${body.slice(10, 15)}-${body.slice(15, 20)}-${body.slice(20, 26)}`
}

const normalizeRecoveryKey = (input) => {
  if (typeof input !== 'string') return ''
  let cleaned = input.toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (cleaned.startsWith('OMEGA')) {
    cleaned = cleaned.slice(5)
  }
  // Map commonly misread characters per Crockford convention
  cleaned = cleaned.replace(/O/g, '0').replace(/[IL]/g, '1')
  if (cleaned.length !== 26) {
    return ''
  }
  for (const ch of cleaned) {
    if (!RECOVERY_ALPHABET.includes(ch)) return ''
  }
  return `OMEGA-${cleaned.slice(0, 5)}-${cleaned.slice(5, 10)}-${cleaned.slice(10, 15)}-${cleaned.slice(15, 20)}-${cleaned.slice(20, 26)}`
}

const encryptAesGcm = (plaintextUtf8, keyBuffer) => {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuffer, iv)
  const encrypted = Buffer.concat([cipher.update(plaintextUtf8, 'utf8'), cipher.final()])
  const authTag = cipher.getAuthTag()
  return {
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    ciphertext: encrypted.toString('base64')
  }
}

const decryptAesGcm = ({ iv, authTag, ciphertext }, keyBuffer) => {
  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuffer, Buffer.from(iv, 'hex'))
  decipher.setAuthTag(Buffer.from(authTag, 'hex'))
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(ciphertext, 'base64')),
    decipher.final()
  ])
  return decrypted.toString('utf8')
}

const wrapDekWithRecoveryKey = (dekHex, recoveryKey) => {
  const cleanDek = validateDekHex(dekHex)
  const canonicalKey = normalizeRecoveryKey(recoveryKey)
  if (!canonicalKey) {
    throw new Error('Recovery Key format is invalid. Expected OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX.')
  }
  const salt = crypto.randomBytes(16)
  const kek = crypto.scryptSync(canonicalKey, salt, 32, { N: 16384, r: 8, p: 1 })
  const sealed = encryptAesGcm(cleanDek, kek)
  kek.fill(0)
  return {
    kdf: 'scrypt-16384-8-1',
    salt: salt.toString('hex'),
    iv: sealed.iv,
    authTag: sealed.authTag,
    wrappedDek: sealed.ciphertext
  }
}

const unwrapDekWithRecoveryKey = (recoveryKey, envelope) => {
  const canonicalKey = normalizeRecoveryKey(recoveryKey)
  if (!canonicalKey) {
    throw new Error('Recovery Key format is invalid. Please check all 26 characters after OMEGA-.')
  }
  if (!envelope || !envelope.salt || !envelope.iv || !envelope.authTag || !envelope.wrappedDek) {
    throw new Error('Backup recovery envelope is missing or corrupted.')
  }
  const salt = Buffer.from(envelope.salt, 'hex')
  const kek = crypto.scryptSync(canonicalKey, salt, 32, { N: 16384, r: 8, p: 1 })
  try {
    const dekHex = decryptAesGcm(
      {
        iv: envelope.iv,
        authTag: envelope.authTag,
        ciphertext: envelope.wrappedDek
      },
      kek
    )
    return validateDekHex(dekHex)
  } catch (_) {
    throw new Error('Invalid Recovery Key: unable to unlock backup.')
  } finally {
    kek.fill(0)
  }
}

const deriveNodeFallbackKey = (dbDir) => {
  const material = process.env.OMEGA_TEST_MACHINE_SECRET || `${os.hostname()}|${os.userInfo().username}|${resolveDir(dbDir)}`
  return crypto.scryptSync(material, 'omega-test-dpapi-fallback', 32, { N: 4096, r: 8, p: 1 })
}

const protectMachineSecret = (plaintextUtf8, dbDir) => {
  if (customMachineAdapter && typeof customMachineAdapter.protect === 'function') {
    return `custom:${customMachineAdapter.protect(plaintextUtf8, dbDir)}`
  }

  if (process.versions && process.versions.electron) {
    const { safeStorage } = require('electron')
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption (Windows DPAPI safeStorage) is unavailable.')
    }
    return `dpapi:${safeStorage.encryptString(plaintextUtf8).toString('base64')}`
  }

  // Non-Electron Node runtime fallback for automated test suites
  const key = deriveNodeFallbackKey(dbDir)
  try {
    const sealed = encryptAesGcm(plaintextUtf8, key)
    return `node:${JSON.stringify(sealed)}`
  } finally {
    key.fill(0)
  }
}

const unprotectMachineSecret = (wrappedValue, dbDir) => {
  if (typeof wrappedValue !== 'string' || !wrappedValue.includes(':')) {
    throw new Error('Corrupted machine secret wrapper in keystore.')
  }

  if (wrappedValue.startsWith('custom:')) {
    if (!customMachineAdapter || typeof customMachineAdapter.unprotect !== 'function') {
      throw new Error('Custom machine keystore adapter is missing.')
    }
    return customMachineAdapter.unprotect(wrappedValue.slice(7), dbDir)
  }

  if (wrappedValue.startsWith('dpapi:')) {
    if (!(process.versions && process.versions.electron)) {
      throw new Error('DPAPI-sealed keystore can only be unlocked inside the Electron runtime.')
    }
    const { safeStorage } = require('electron')
    if (!safeStorage || !safeStorage.isEncryptionAvailable()) {
      throw new Error('OS credential encryption (Windows DPAPI safeStorage) is unavailable.')
    }
    const buf = Buffer.from(wrappedValue.slice(6), 'base64')
    return safeStorage.decryptString(buf)
  }

  if (wrappedValue.startsWith('node:')) {
    if (process.versions && process.versions.electron) {
      throw new Error('Refusing non-DPAPI test keystore inside packaged/Electron runtime.')
    }
    const key = deriveNodeFallbackKey(dbDir)
    try {
      const sealed = JSON.parse(wrappedValue.slice(5))
      return decryptAesGcm(sealed, key)
    } finally {
      key.fill(0)
    }
  }

  throw new Error('Unknown keystore wrapper prefix.')
}

const writeKeystoreAtomically = (keystorePath, data) => {
  const dir = path.dirname(keystorePath)
  fs.mkdirSync(dir, { recursive: true })
  const tmpPath = `${keystorePath}.tmp-${process.pid}-${Date.now()}`
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), { encoding: 'utf8', mode: 0o600 })
  fs.renameSync(tmpPath, keystorePath)
}

const readKeystore = (dbDir) => {
  const keystorePath = getKeystorePath(dbDir)
  if (!fs.existsSync(keystorePath)) return null
  const raw = fs.readFileSync(keystorePath, 'utf8')
  const parsed = JSON.parse(raw)
  if (!parsed || !parsed.wrappedDekMachine || !parsed.recoveryEnvelope) {
    throw new Error('Keystore file is corrupted or incomplete.')
  }
  return parsed
}

const ensureKeystore = (dbDir) => {
  const resolved = resolveDir(dbDir)
  const existing = readKeystore(resolved)
  if (existing) {
    const dekHex = validateDekHex(unprotectMachineSecret(existing.wrappedDekMachine, resolved))
    cachedKeysByDir.set(resolved, dekHex)
    return {
      keystore: existing,
      createdNow: false,
      dekHex
    }
  }

  const dekHex = crypto.randomBytes(32).toString('hex')
  const recoveryKey = generateRecoveryKey()
  const recoveryEnvelope = wrapDekWithRecoveryKey(dekHex, recoveryKey)
  const dekFingerprint = computeDekFingerprint(dekHex)

  const keystore = {
    version: KEYSTORE_VERSION,
    cipher: CIPHER_NAME,
    dekFingerprint,
    createdAt: new Date().toISOString(),
    recoveryKeyAcknowledged: false,
    recoveryKeyAcknowledgedAt: null,
    wrappedDekMachine: protectMachineSecret(dekHex, resolved),
    wrappedRecoveryKeyMachine: protectMachineSecret(recoveryKey, resolved),
    recoveryEnvelope
  }

  writeKeystoreAtomically(getKeystorePath(resolved), keystore)
  cachedKeysByDir.set(resolved, dekHex)

  return {
    keystore,
    createdNow: true,
    dekHex,
    recoveryKey
  }
}

const getDekHex = (dbDir) => {
  const resolved = resolveDir(dbDir)
  if (cachedKeysByDir.has(resolved)) {
    return cachedKeysByDir.get(resolved)
  }
  const result = ensureKeystore(resolved)
  return result.dekHex
}

const getKeystoreStatus = (dbDir) => {
  const keystore = readKeystore(dbDir)
  if (!keystore) {
    return {
      initialized: false,
      cipher: CIPHER_NAME,
      dekFingerprint: null,
      recoveryKeyAcknowledged: false,
      recoveryKeyAcknowledgedAt: null,
      canRevealRecoveryKey: false
    }
  }
  return {
    initialized: true,
    cipher: keystore.cipher || CIPHER_NAME,
    dekFingerprint: keystore.dekFingerprint,
    createdAt: keystore.createdAt,
    recoveryKeyAcknowledged: Boolean(keystore.recoveryKeyAcknowledged),
    recoveryKeyAcknowledgedAt: keystore.recoveryKeyAcknowledgedAt || null,
    canRevealRecoveryKey: Boolean(keystore.wrappedRecoveryKeyMachine)
  }
}

const getRecoveryEnvelope = (dbDir) => {
  const resolved = resolveDir(dbDir)
  const keystore = readKeystore(resolved) || ensureKeystore(resolved).keystore
  return {
    cipher: keystore.cipher || CIPHER_NAME,
    dekFingerprint: keystore.dekFingerprint,
    recoveryEnvelope: keystore.recoveryEnvelope
  }
}

const revealRecoveryKey = (dbDir) => {
  const resolved = resolveDir(dbDir)
  const keystore = readKeystore(resolved)
  if (!keystore || !keystore.wrappedRecoveryKeyMachine) {
    throw new Error('Recovery Key is not stored in local machine keystore.')
  }
  return unprotectMachineSecret(keystore.wrappedRecoveryKeyMachine, resolved)
}

const acknowledgeRecoveryKey = (dbDir) => {
  const resolved = resolveDir(dbDir)
  const keystore = readKeystore(resolved)
  if (!keystore) {
    throw new Error('Keystore is not initialized.')
  }
  const updated = {
    ...keystore,
    recoveryKeyAcknowledged: true,
    recoveryKeyAcknowledgedAt: new Date().toISOString()
  }
  writeKeystoreAtomically(getKeystorePath(resolved), updated)
  return getKeystoreStatus(resolved)
}

const installRestoredDek = (dbDir, dekHex, recoveryKey = null, recoveryEnvelope = null) => {
  const resolved = resolveDir(dbDir)
  const cleanDek = validateDekHex(dekHex)
  const dekFingerprint = computeDekFingerprint(cleanDek)

  let finalRecoveryKey = recoveryKey ? normalizeRecoveryKey(recoveryKey) : null
  let finalEnvelope = recoveryEnvelope

  if (!finalEnvelope) {
    if (!finalRecoveryKey) {
      finalRecoveryKey = generateRecoveryKey()
    }
    finalEnvelope = wrapDekWithRecoveryKey(cleanDek, finalRecoveryKey)
  }

  const keystore = {
    version: KEYSTORE_VERSION,
    cipher: CIPHER_NAME,
    dekFingerprint,
    createdAt: new Date().toISOString(),
    recoveryKeyAcknowledged: Boolean(finalRecoveryKey),
    recoveryKeyAcknowledgedAt: finalRecoveryKey ? new Date().toISOString() : null,
    wrappedDekMachine: protectMachineSecret(cleanDek, resolved),
    wrappedRecoveryKeyMachine: finalRecoveryKey ? protectMachineSecret(finalRecoveryKey, resolved) : null,
    recoveryEnvelope: finalEnvelope
  }

  writeKeystoreAtomically(getKeystorePath(resolved), keystore)
  cachedKeysByDir.set(resolved, cleanDek)
  return getKeystoreStatus(resolved)
}

const clearMemoryCache = () => {
  cachedKeysByDir.clear()
}

module.exports = {
  CIPHER_NAME,
  KEYSTORE_FILENAME,
  validateDekHex,
  computeDekFingerprint,
  generateRecoveryKey,
  normalizeRecoveryKey,
  wrapDekWithRecoveryKey,
  unwrapDekWithRecoveryKey,
  ensureKeystore,
  getDekHex,
  getKeystoreStatus,
  getRecoveryEnvelope,
  revealRecoveryKey,
  acknowledgeRecoveryKey,
  installRestoredDek,
  clearMemoryCache,
  setMachineAdapterForTest
}
