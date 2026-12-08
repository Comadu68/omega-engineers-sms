import data from '../../shared/permissions.data.json'

export const MODULE_PERMISSIONS = data.modules
export const ACTION_PERMISSIONS = data.actions

export const canAccessModule = (role, moduleId) => {
  if (!role) return false
  if (role === 'admin_owner') return true
  const allowed = MODULE_PERMISSIONS[moduleId] || []
  return allowed.includes(role)
}

export const canPerformAction = (userOrRole, actionKey) => {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole && userOrRole.role
  if (!role) return false
  const allowed = ACTION_PERMISSIONS[actionKey] || []
  return allowed.includes(role)
}

export const getDefaultTabForRole = (role) => {
  switch (role) {
    case 'mechanic':
      return 'jobcards'
    case 'inventory_billing':
      return 'inventory'
    case 'receptionist_service_advisor':
      return 'appointments'
    default:
      return 'dashboard'
  }
}
