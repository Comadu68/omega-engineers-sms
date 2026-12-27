const dbHelper = require('../../database/db.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')

const list = () => {
  const sql = `
    SELECT m.id, m.user_id AS userId, m.name, m.phone, m.specialty,
           m.availability_status AS availabilityStatus,
           m.is_active AS isActive, m.created_at AS createdAt,
           COUNT(CASE WHEN j.status IN ('pending', 'in_progress') THEN 1 END) AS activeWorkload,
           u.username AS linkedUsername
    FROM mechanics m
    LEFT JOIN users u ON u.id = m.user_id
    LEFT JOIN job_assignments ja ON ja.mechanic_id = m.id AND ja.unassigned_at IS NULL
    LEFT JOIN job_cards j ON j.id = ja.job_card_id AND j.status IN ('pending', 'in_progress')
    GROUP BY m.id
    ORDER BY m.is_active DESC, m.name ASC
  `
  return dbHelper.queryAll(sql)
}

const get = (id) => {
  const mechanic = dbHelper.queryOne(
    `SELECT m.id, m.user_id AS userId, m.name, m.phone, m.specialty,
            m.availability_status AS availabilityStatus,
            m.is_active AS isActive, m.created_at AS createdAt,
            u.username AS linkedUsername
     FROM mechanics m
     LEFT JOIN users u ON u.id = m.user_id
     WHERE m.id = ?`,
    [id]
  )
  if (!mechanic) return null

  const assignedJobs = dbHelper.queryAll(
    `SELECT j.id, j.job_no AS jobNo, j.status, j.complaint, j.opened_at AS openedAt,
            v.registration_no AS registrationNo, v.model AS vehicleModel,
            c.full_name AS customerName
     FROM job_cards j
     JOIN job_assignments ja ON ja.job_card_id = j.id AND ja.unassigned_at IS NULL
     JOIN vehicles v ON v.id = j.vehicle_id
     JOIN customers c ON c.id = j.customer_id
     WHERE ja.mechanic_id = ? AND j.status IN ('pending', 'in_progress')
     ORDER BY j.opened_at DESC`,
    [id]
  )

  return {
    ...mechanic,
    assignedJobs
  }
}

const assertAssignable = (mechanicId) => {
  const m = dbHelper.queryOne(
    'SELECT id, is_active, availability_status FROM mechanics WHERE id = ?',
    [mechanicId]
  )
  if (!m) throw new Error('Mechanic not found.')
  if (!m.is_active) throw new Error('Cannot assign an inactive mechanic.')
  if (m.availability_status === 'off_duty') throw new Error('Cannot assign a mechanic who is off duty.')
  return m
}

const create = (
  { name, phone = '', specialty = 'General Repair', availabilityStatus = 'available', userId = null },
  { callerUserId = null } = {}
) => {
  if (!name) throw new Error('Mechanic name is required.')

  const result = dbHelper.runSql(
    `INSERT INTO mechanics (name, phone, specialty, availability_status, user_id, is_active)
     VALUES (?, ?, ?, ?, ?, 1)`,
    [name.trim(), phone.trim(), specialty.trim(), availabilityStatus, userId || null]
  )

  const created = get(result.lastInsertRowid)
  logAudit({
    userId: callerUserId,
    action: 'create_mechanic',
    entityType: 'mechanics',
    entityId: String(created.id),
    details: { name: created.name, specialty: created.specialty, availabilityStatus: created.availabilityStatus }
  })
  return created
}

const update = (id, { name, phone, specialty, availabilityStatus, isActive, userId }, { callerUserId = null } = {}) => {
  const existing = dbHelper.queryOne('SELECT id, name, availability_status, is_active FROM mechanics WHERE id = ?', [id])
  if (!existing) throw new Error('Mechanic not found.')

  dbHelper.runSql(
    `UPDATE mechanics
     SET name = COALESCE(?, name),
         phone = COALESCE(?, phone),
         specialty = COALESCE(?, specialty),
         availability_status = COALESCE(?, availability_status),
         is_active = COALESCE(?, is_active),
         user_id = COALESCE(?, user_id),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = ?`,
    [
      name?.trim() || null,
      phone?.trim() ?? null,
      specialty?.trim() ?? null,
      availabilityStatus || null,
      isActive !== undefined ? isActive : null,
      userId !== undefined ? userId : null,
      id
    ]
  )

  const updated = get(id)
  logAudit({
    userId: callerUserId,
    action: 'update_mechanic',
    entityType: 'mechanics',
    entityId: String(id),
    details: {
      old: { name: existing.name, availabilityStatus: existing.availability_status, isActive: existing.is_active },
      new: { name: updated.name, availabilityStatus: updated.availabilityStatus, isActive: updated.isActive }
    }
  })
  return updated
}

const updateStatus = (id, availabilityStatus, { callerUserId = null } = {}) => {
  const valid = ['available', 'busy', 'off_duty']
  if (!valid.includes(availabilityStatus)) {
    throw new Error('Invalid availability status.')
  }
  const existing = dbHelper.queryOne('SELECT id, availability_status FROM mechanics WHERE id = ?', [id])
  if (!existing) throw new Error('Mechanic not found.')

  dbHelper.runSql(
    'UPDATE mechanics SET availability_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [availabilityStatus, id]
  )

  logAudit({
    userId: callerUserId,
    action: 'update_mechanic_status',
    entityType: 'mechanics',
    entityId: String(id),
    details: { oldStatus: existing.availability_status, newStatus: availabilityStatus }
  })
  return get(id)
}

module.exports = {
  list,
  get,
  assertAssignable,
  create,
  update,
  updateStatus
}
