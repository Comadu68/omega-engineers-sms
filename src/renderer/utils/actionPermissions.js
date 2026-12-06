import * as permissions from './permissions'

const ACTION_ROLE_FALLBACK = {
  'customers.create': ['admin_owner', 'receptionist_service_advisor'],
  'customers.edit': ['admin_owner', 'receptionist_service_advisor'],
  'vehicles.create': ['admin_owner', 'receptionist_service_advisor'],
  'vehicles.edit': ['admin_owner', 'receptionist_service_advisor'],
  'vehicles.delete': ['admin_owner'],
  'jobs.create': ['admin_owner', 'receptionist_service_advisor'],
  'jobs.cancel': ['admin_owner', 'receptionist_service_advisor'],
  'jobs.edit_tasks': ['admin_owner', 'receptionist_service_advisor', 'mechanic'],
  'invoices.void': ['admin_owner'],
  'payments.record': ['admin_owner', 'inventory_billing']
}

/**
 * Resolve action-level UI permissions via shared canPerformAction when available,
 * falling back to the audited action matrix until permissions.data.json lands.
 */
export const canPerformAction = (userOrRole, actionKey) => {
  if (typeof permissions.canPerformAction === 'function') {
    return permissions.canPerformAction(userOrRole, actionKey)
  }

  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole?.role
  if (!role) return false
  if (role === 'admin_owner') return true
  const allowed = ACTION_ROLE_FALLBACK[actionKey] || []
  return allowed.includes(role)
}
