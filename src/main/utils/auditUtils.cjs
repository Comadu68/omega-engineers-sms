const dbHelper = require('../../database/db.cjs')

/**
 * Insert an immutable row into audit_log using the trusted server-side userId.
 */
const logAudit = ({ userId = null, action, entityType = null, entityId = null, details = null }) => {
  const numericUserId =
    userId !== null && userId !== undefined && Number.isInteger(Number(userId)) && Number(userId) > 0
      ? Number(userId)
      : null

  dbHelper.runSql(
    `INSERT INTO audit_log (user_id, action, entity_type, entity_id, details_json)
     VALUES (?, ?, ?, ?, ?)`,
    [
      numericUserId,
      String(action),
      entityType ? String(entityType) : null,
      entityId !== null && entityId !== undefined ? String(entityId) : null,
      details !== null && details !== undefined ? JSON.stringify(details) : null
    ]
  )
}

module.exports = { logAudit }
