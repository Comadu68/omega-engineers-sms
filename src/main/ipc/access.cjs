const { requireAuthenticatedSession } = require('./auth.ipc.cjs')

const R = Object.freeze({
  ADMIN: 'admin_owner',
  FRONT: 'receptionist_service_advisor',
  RECEPTIONIST: 'receptionist_service_advisor',
  MECH: 'mechanic',
  MECHANIC: 'mechanic',
  BILL: 'inventory_billing',
  BILLING: 'inventory_billing'
})

const ALL = Object.freeze([R.ADMIN, R.FRONT, R.MECH, R.BILL])
const FRONT_DESK = Object.freeze([R.ADMIN, R.FRONT])
const BILLING = Object.freeze([R.ADMIN, R.BILL])

/**
 * Resolve the caller from THIS window's session (fresh role + is_active from SQLite),
 * then enforce the role allow-list before any handler logic runs.
 */
const authorize = (event, allowed = ALL) => {
  const caller = requireAuthenticatedSession(event)
  if (Array.isArray(allowed) && !allowed.includes(caller.role)) {
    throw new Error('Access denied: your role is not permitted for this action.')
  }
  return caller
}

module.exports = { authorize, R, ALL, FRONT_DESK, BILLING }
