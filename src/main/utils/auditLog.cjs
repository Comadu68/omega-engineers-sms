const dbHelper = require('../../database/db.cjs')

const logAudit = ({ userId = null, action, entityType = null, entityId = null, details = null }) => {
  if (!action) return
  dbHelper.runSql(
    'INSERT INTO audit_log (user_id, action, entity_type, entity_id, details_json) VALUES (?, ?, ?, ?, ?)',
    [userId, action, entityType, entityId != null ? String(entityId) : null, details ? JSON.stringify(details) : null]
  )
}

module.exports = { logAudit }
