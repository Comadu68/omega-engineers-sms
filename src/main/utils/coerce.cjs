/**
 * Safe input coercion helpers to avoid TypeErrors or NaN propagation
 * when IPC payloads pass unexpected types (objects, null, undefined, booleans).
 */

const asTrimmedString = (val, fallback = '') => {
  if (typeof val === 'string') return val.trim()
  return fallback
}

const asOptionalTrimmedString = (val) => {
  if (typeof val !== 'string') return null
  const trimmed = val.trim()
  return trimmed ? trimmed : null
}

const asNonNegativeNumber = (val, fallback = 0) => {
  if (typeof val === 'boolean' || val === null || val === undefined || val === '') {
    return fallback
  }
  const num = Number(val)
  if (!Number.isFinite(num) || num < 0) {
    return fallback
  }
  return num
}

const asOptionalInt = (val) => {
  if (val === null || val === undefined || typeof val === 'boolean') return null
  const str = String(val).trim()
  if (!str) return null
  const parsed = parseInt(str, 10)
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null
}

module.exports = {
  asTrimmedString,
  asOptionalTrimmedString,
  asNonNegativeNumber,
  asOptionalInt
}
