const crypto = require('crypto')
const fs = require('fs')
const path = require('path')

const OBAK_MAGIC = Buffer.from('OMGBK01\0', 'utf8') // 8 bytes
const HEADER_LEN_BYTES = 4
const MAX_HEADER_BYTES = 1024 * 1024 // 1 MB safety cap

const computeFileSha256 = (filePath, startOffset = 0) => {
  const stat = fs.statSync(filePath)
  const totalBytes = Math.max(0, stat.size - startOffset)
  const hash = crypto.createHash('sha256')
  const fd = fs.openSync(filePath, 'r')
  const buf = Buffer.allocUnsafe(64 * 1024)
  try {
    let pos = startOffset
    while (pos < stat.size) {
      const bytesRead = fs.readSync(fd, buf, 0, Math.min(buf.length, stat.size - pos), pos)
      if (bytesRead <= 0) break
      hash.update(buf.subarray(0, bytesRead))
      pos += bytesRead
    }
  } finally {
    fs.closeSync(fd)
  }
  return {
    sha256: hash.digest('hex'),
    sizeBytes: totalBytes
  }
}

const isObakFile = (filePath) => {
  if (!filePath || !fs.existsSync(filePath)) return false
  const stat = fs.statSync(filePath)
  if (stat.size < OBAK_MAGIC.length + HEADER_LEN_BYTES) return false
  const fd = fs.openSync(filePath, 'r')
  try {
    const magicBuf = Buffer.alloc(OBAK_MAGIC.length)
    fs.readSync(fd, magicBuf, 0, OBAK_MAGIC.length, 0)
    return magicBuf.equals(OBAK_MAGIC)
  } finally {
    fs.closeSync(fd)
  }
}

const readObakHeaderOnly = (obakPath) => {
  if (!obakPath || !fs.existsSync(obakPath)) {
    throw new Error('Backup file does not exist.')
  }
  const stat = fs.statSync(obakPath)
  if (stat.size < OBAK_MAGIC.length + HEADER_LEN_BYTES) {
    throw new Error('Invalid .obak backup file: file is too small.')
  }

  const fd = fs.openSync(obakPath, 'r')
  try {
    const prefix = Buffer.alloc(OBAK_MAGIC.length + HEADER_LEN_BYTES)
    fs.readSync(fd, prefix, 0, prefix.length, 0)
    if (!prefix.subarray(0, OBAK_MAGIC.length).equals(OBAK_MAGIC)) {
      throw new Error('Invalid .obak file header signature.')
    }
    const headerLen = prefix.readUInt32BE(OBAK_MAGIC.length)
    if (headerLen <= 0 || headerLen > MAX_HEADER_BYTES || OBAK_MAGIC.length + HEADER_LEN_BYTES + headerLen > stat.size) {
      throw new Error('Corrupted .obak header length.')
    }
    const headerBuf = Buffer.alloc(headerLen)
    fs.readSync(fd, headerBuf, 0, headerLen, OBAK_MAGIC.length + HEADER_LEN_BYTES)
    const header = JSON.parse(headerBuf.toString('utf8'))
    const payloadOffset = OBAK_MAGIC.length + HEADER_LEN_BYTES + headerLen
    const actualPayloadSize = stat.size - payloadOffset
    return { header, payloadOffset, actualPayloadSize }
  } finally {
    fs.closeSync(fd)
  }
}

const packObak = (encryptedDbPath, destObakPath, metadata = {}) => {
  if (!fs.existsSync(encryptedDbPath)) {
    throw new Error('Source encrypted snapshot missing before packaging.')
  }
  const { sha256, sizeBytes } = computeFileSha256(encryptedDbPath, 0)
  const header = {
    formatVersion: 1,
    appVersion: metadata.appVersion || '0.1.0',
    schemaVersion: metadata.schemaVersion || '2',
    backupType: metadata.backupType || 'manual',
    createdAt: metadata.createdAt || new Date().toISOString(),
    cipher: metadata.cipher || 'chacha20',
    dekFingerprint: metadata.dekFingerprint || '',
    payloadSize: sizeBytes,
    payloadSha256: sha256,
    recoveryEnvelope: metadata.recoveryEnvelope || null
  }

  const headerBuf = Buffer.from(JSON.stringify(header), 'utf8')
  const lenBuf = Buffer.alloc(HEADER_LEN_BYTES)
  lenBuf.writeUInt32BE(headerBuf.length, 0)

  const destDir = path.dirname(destObakPath)
  fs.mkdirSync(destDir, { recursive: true })
  const tmpDest = `${destObakPath}.tmp-${process.pid}-${Date.now()}`

  const readFd = fs.openSync(encryptedDbPath, 'r')
  const writeFd = fs.openSync(tmpDest, 'w')
  const copyBuf = Buffer.allocUnsafe(64 * 1024)
  try {
    fs.writeSync(writeFd, OBAK_MAGIC)
    fs.writeSync(writeFd, lenBuf)
    fs.writeSync(writeFd, headerBuf)

    let pos = 0
    while (pos < sizeBytes) {
      const n = fs.readSync(readFd, copyBuf, 0, Math.min(copyBuf.length, sizeBytes - pos), pos)
      if (n <= 0) break
      fs.writeSync(writeFd, copyBuf, 0, n)
      pos += n
    }
    fs.fsyncSync(writeFd)
  } catch (err) {
    try { fs.closeSync(readFd) } catch (_) {}
    try { fs.closeSync(writeFd) } catch (_) {}
    if (fs.existsSync(tmpDest)) try { fs.unlinkSync(tmpDest) } catch (_) {}
    throw err
  }
  fs.closeSync(readFd)
  fs.closeSync(writeFd)

  fs.renameSync(tmpDest, destObakPath)
  const stat = fs.statSync(destObakPath)
  return {
    header,
    fileSizeBytes: stat.size
  }
}

const inspectObak = (obakPath, { verifyChecksum = true } = {}) => {
  const { header, payloadOffset, actualPayloadSize } = readObakHeaderOnly(obakPath)
  if (header.payloadSize !== undefined && actualPayloadSize !== header.payloadSize) {
    throw new Error('Backup integrity check failed: payload size mismatch (file may be truncated).')
  }

  let checksumValid = null
  let actualSha256 = null
  if (verifyChecksum) {
    const digest = computeFileSha256(obakPath, payloadOffset)
    actualSha256 = digest.sha256
    checksumValid = Boolean(header.payloadSha256 && actualSha256 === header.payloadSha256)
    if (!checksumValid) {
      throw new Error('Backup integrity check failed: SHA-256 checksum mismatch (file is corrupted or modified).')
    }
  }

  return {
    header,
    payloadOffset,
    actualPayloadSize,
    checksumValid,
    actualSha256
  }
}

const extractObakPayload = (obakPath, destEncryptedDbPath) => {
  const { header, payloadOffset, actualPayloadSize } = inspectObak(obakPath, { verifyChecksum: true })

  fs.mkdirSync(path.dirname(destEncryptedDbPath), { recursive: true })
  const readFd = fs.openSync(obakPath, 'r')
  const writeFd = fs.openSync(destEncryptedDbPath, 'w')
  const buf = Buffer.allocUnsafe(64 * 1024)
  try {
    let pos = payloadOffset
    const end = payloadOffset + actualPayloadSize
    while (pos < end) {
      const n = fs.readSync(readFd, buf, 0, Math.min(buf.length, end - pos), pos)
      if (n <= 0) break
      fs.writeSync(writeFd, buf, 0, n)
      pos += n
    }
    fs.fsyncSync(writeFd)
  } catch (err) {
    try { fs.closeSync(readFd) } catch (_) {}
    try { fs.closeSync(writeFd) } catch (_) {}
    if (fs.existsSync(destEncryptedDbPath)) try { fs.unlinkSync(destEncryptedDbPath) } catch (_) {}
    throw err
  }
  fs.closeSync(readFd)
  fs.closeSync(writeFd)

  return header
}

module.exports = {
  OBAK_MAGIC,
  isObakFile,
  readObakHeaderOnly,
  packObak,
  inspectObak,
  extractObakPayload,
  computeFileSha256
}
