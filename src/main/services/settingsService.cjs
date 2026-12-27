const dbHelper = require('../../database/db.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')

const DEFAULT_SETTINGS = {
  station_name: 'Omega Engineers Service Station',
  company_name: 'Solotrade Company',
  station_address: '123 Galle Road, Colombo',
  station_phone: '011 234 5678',
  currency_symbol: 'Rs.',
  appointment_daily_capacity: '8',
  inventory_cost_method: 'FIFO',
  auto_backup_on_exit: 'false',
  tax_rate_percent: '0',
  auto_backup_dir: '',
  auto_backup_skipped: 'false',
  auto_backup_retention: '30',
  auto_backup_same_disk_ack: 'false',
  idle_lock_minutes: '15'
}

const SETTING_SCHEMA = {
  station_name:               { type: 'string', max: 120, required: true },
  company_name:               { type: 'string', max: 120 },
  station_address:            { type: 'string', max: 250 },
  station_phone:              { type: 'string', max: 30 },
  currency_symbol:            { type: 'string', max: 5 },
  appointment_daily_capacity: { type: 'int', min: 1, max: 50 },
  inventory_cost_method:      { type: 'enum', values: ['FIFO'] },
  auto_backup_on_exit:        { type: 'bool' },
  tax_rate_percent:           { type: 'number', min: 0, max: 100 },
  idle_lock_minutes:          { type: 'int', min: 0, max: 240 },
  auto_backup_retention:      { type: 'int', min: 1, max: 365 }
}

const INTERNAL_BACKUP_KEYS = new Set([
  'auto_backup_dir',
  'auto_backup_skipped',
  'auto_backup_same_disk_ack',
  'last_auto_backup_at',
  'last_auto_backup_error',
  'last_external_backup_at',
  'last_external_backup_drive',
  'system_installed_at'
])

const validateSetting = (key, value) => {
  if (INTERNAL_BACKUP_KEYS.has(key)) {
    return value == null ? '' : String(value)
  }
  if (!Object.prototype.hasOwnProperty.call(SETTING_SCHEMA, key)) {
    throw new Error('Unknown setting: ' + key)
  }
  const schema = SETTING_SCHEMA[key]

  if (schema.type === 'string') {
    const str = value == null ? '' : String(value).trim()
    if (schema.required && !str) {
      throw new Error(`${key} is required.`)
    }
    if (schema.max && str.length > schema.max) {
      throw new Error(`${key} must be at most ${schema.max} characters.`)
    }
    return str
  }

  if (schema.type === 'int') {
    const str = String(value ?? '').trim()
    if (!/^-?\d+$/.test(str)) {
      throw new Error(`${key} must be an integer between ${schema.min} and ${schema.max}.`)
    }
    const num = Number(str)
    if (num < schema.min || num > schema.max) {
      throw new Error(`${key} must be between ${schema.min} and ${schema.max}.`)
    }
    return String(num)
  }

  if (schema.type === 'number') {
    const str = String(value ?? '').trim()
    const num = Number(str)
    if (str === '' || !Number.isFinite(num) || num < schema.min || num > schema.max) {
      throw new Error(`${key} must be a number between ${schema.min} and ${schema.max}.`)
    }
    return String(num)
  }

  if (schema.type === 'enum') {
    const str = String(value ?? '').trim()
    if (!schema.values.includes(str)) {
      throw new Error(`${key} must be one of: ${schema.values.join(', ')}.`)
    }
    return str
  }

  if (schema.type === 'bool') {
    if (typeof value === 'boolean') return value ? 'true' : 'false'
    const str = String(value ?? '').trim().toLowerCase()
    if (str !== 'true' && str !== 'false') {
      throw new Error(`${key} must be true or false.`)
    }
    return str
  }

  return String(value)
}

const getAll = () => {
  const rows = dbHelper.queryAll('SELECT key, value FROM app_settings')
  const settings = { ...DEFAULT_SETTINGS }
  rows.forEach((r) => {
    settings[r.key] = r.value
  })
  return settings
}

const get = (key) => {
  const row = dbHelper.queryOne('SELECT value FROM app_settings WHERE key = ?', [key])
  return row ? row.value : DEFAULT_SETTINGS[key] || null
}

const upsertSetting = (key, normalizedValue) => {
  dbHelper.runSql(
    `INSERT INTO app_settings (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, normalizedValue]
  )
}

const update = (key, value, { callerUserId = null } = {}) => {
  const normalized = validateSetting(key, value)
  const oldValue = get(key)
  upsertSetting(key, normalized)
  if (!INTERNAL_BACKUP_KEYS.has(key)) {
    logAudit({
      userId: callerUserId,
      action: 'update_settings',
      entityType: 'app_settings',
      entityId: key,
      details: { [key]: { old: oldValue, new: normalized } }
    })
  }
  return { key, value: normalized }
}

const updateMultiple = (settingsMap, { callerUserId = null } = {}) => {
  if (!settingsMap || typeof settingsMap !== 'object' || Array.isArray(settingsMap)) {
    throw new Error('Settings payload must be an object.')
  }

  return dbHelper.runTransaction(() => {
    const current = getAll()
    const changes = {}

    for (const [key, value] of Object.entries(settingsMap)) {
      if (value === undefined || value === null) continue
      const normalized = validateSetting(key, value)
      if (!INTERNAL_BACKUP_KEYS.has(key) && current[key] !== normalized) {
        changes[key] = { old: current[key] ?? null, new: normalized }
      }
      upsertSetting(key, normalized)
    }

    if (Object.keys(changes).length > 0) {
      logAudit({
        userId: callerUserId,
        action: 'update_settings',
        entityType: 'app_settings',
        entityId: 'settings',
        details: changes
      })
    }

    return getAll()
  })
}

const getAuditLogs = ({ limit = 50 } = {}) => {
  const parsed = Number.parseInt(limit, 10)
  const safeLimit = Number.isFinite(parsed) ? Math.min(200, Math.max(1, parsed)) : 50
  return dbHelper.queryAll(
    `SELECT a.id, a.user_id AS userId, a.action, a.entity_type AS entityType,
            a.entity_id AS entityId, a.details_json AS detailsJson, a.created_at AS createdAt,
            u.username, u.display_name AS displayName, u.role
     FROM audit_log a
     LEFT JOIN users u ON u.id = a.user_id
     ORDER BY a.id DESC LIMIT ?`,
    [safeLimit]
  )
}

module.exports = {
  SETTING_SCHEMA,
  getAll,
  get,
  update,
  updateMultiple,
  getAuditLogs
}
