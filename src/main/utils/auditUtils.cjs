const crypto = require('crypto')
const dbHelper = require('../../database/db.cjs')

const GENESIS_PREV_HASH = 'GENESIS'
const AUDIT_TIP_META_KEY = 'audit_chain_tip'

const computeAuditRowHash = ({
  prevHash,
  userId,
  action,
  entityType,
  entityId,
  detailsJson,
  createdAt
}) => {
  const payload = JSON.stringify([
    prevHash || GENESIS_PREV_HASH,
    userId !== null && userId !== undefined ? Number(userId) : null,
    String(action),
    entityType ? String(entityType) : null,
    entityId !== null && entityId !== undefined ? String(entityId) : null,
    detailsJson !== null && detailsJson !== undefined ? String(detailsJson) : null,
    String(createdAt)
  ])
  return crypto.createHash('sha256').update(payload).digest('hex')
}

/**
 * Insert an immutable, hash-chained row into audit_log using trusted server-side context.
 */
const logAudit = ({ userId = null, action, entityType = null, entityId = null, details = null }) => {
  const numericUserId =
    userId !== null && userId !== undefined && Number.isInteger(Number(userId)) && Number(userId) > 0
      ? Number(userId)
      : null

  const cleanAction = String(action)
  const cleanEntityType = entityType ? String(entityType) : null
  const cleanEntityId = entityId !== null && entityId !== undefined ? String(entityId) : null
  const detailsJson = details !== null && details !== undefined ? JSON.stringify(details) : null
  const createdAt = new Date().toISOString()

  return dbHelper.runTransaction(() => {
    const db = dbHelper.getDb()
    const lastChained = db
      .prepare('SELECT row_hash AS rowHash FROM audit_log WHERE row_hash IS NOT NULL ORDER BY id DESC LIMIT 1')
      .get()

    const prevHash = lastChained && lastChained.rowHash ? lastChained.rowHash : GENESIS_PREV_HASH
    const rowHash = computeAuditRowHash({
      prevHash,
      userId: numericUserId,
      action: cleanAction,
      entityType: cleanEntityType,
      entityId: cleanEntityId,
      detailsJson,
      createdAt
    })

    const info = db
      .prepare(
        `INSERT INTO audit_log
           (user_id, action, entity_type, entity_id, details_json, created_at, prev_hash, row_hash)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        numericUserId,
        cleanAction,
        cleanEntityType,
        cleanEntityId,
        detailsJson,
        createdAt,
        prevHash,
        rowHash
      )

    db.prepare(
      `INSERT INTO app_meta (key, value) VALUES (?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value`
    ).run(AUDIT_TIP_META_KEY, rowHash)

    return {
      id: Number(info.lastInsertRowid),
      prevHash,
      rowHash,
      createdAt
    }
  })
}

/**
 * Verify cryptographic integrity of the entire audit_log hash chain.
 */
const verifyAuditChain = () => {
  const db = dbHelper.getDb()
  const rows = db
    .prepare(
      `SELECT id, user_id AS userId, action, entity_type AS entityType, entity_id AS entityId,
              details_json AS detailsJson, created_at AS createdAt, prev_hash AS prevHash, row_hash AS rowHash
       FROM audit_log
       ORDER BY id ASC`
    )
    .all()

  const tipMeta = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(AUDIT_TIP_META_KEY)
  const storedTip = tipMeta ? tipMeta.value : null

  let legacyUnchainedCount = 0
  let chainedRows = 0
  let expectedPrevHash = GENESIS_PREV_HASH

  for (const row of rows) {
    if (!row.rowHash) {
      if (chainedRows > 0) {
        return {
          valid: false,
          totalRows: rows.length,
          chainedRows,
          legacyUnchainedCount,
          brokenAtId: row.id,
          reason: `Unchained audit entry detected at record #${row.id} after hash chaining started.`
        }
      }
      legacyUnchainedCount += 1
      continue
    }

    if (row.prevHash !== expectedPrevHash) {
      return {
        valid: false,
        totalRows: rows.length,
        chainedRows,
        legacyUnchainedCount,
        brokenAtId: row.id,
        reason: `Chain break before record #${row.id} (possible row deletion or reordering).`
      }
    }

    const expectedRowHash = computeAuditRowHash({
      prevHash: row.prevHash,
      userId: row.userId,
      action: row.action,
      entityType: row.entityType,
      entityId: row.entityId,
      detailsJson: row.detailsJson,
      createdAt: row.createdAt
    })

    if (expectedRowHash !== row.rowHash) {
      return {
        valid: false,
        totalRows: rows.length,
        chainedRows,
        legacyUnchainedCount,
        brokenAtId: row.id,
        reason: `Tampered field detected in audit record #${row.id} (${row.action}).`
      }
    }

    chainedRows += 1
    expectedPrevHash = row.rowHash
  }

  if (storedTip && chainedRows === 0) {
    return {
      valid: false,
      totalRows: rows.length,
      chainedRows: 0,
      legacyUnchainedCount,
      brokenAtId: null,
      reason: 'Audit trail records were deleted or truncated.'
    }
  }

  if (storedTip && expectedPrevHash !== storedTip) {
    return {
      valid: false,
      totalRows: rows.length,
      chainedRows,
      legacyUnchainedCount,
      brokenAtId: rows.length > 0 ? rows[rows.length - 1].id : null,
      reason: 'Trailing audit log records were deleted or altered (chain tip mismatch).'
    }
  }

  return {
    valid: true,
    totalRows: rows.length,
    chainedRows,
    legacyUnchainedCount,
    tipHash: chainedRows > 0 ? expectedPrevHash : null,
    brokenAtId: null,
    reason: null
  }
}

module.exports = {
  GENESIS_PREV_HASH,
  AUDIT_TIP_META_KEY,
  computeAuditRowHash,
  logAudit,
  verifyAuditChain
}
