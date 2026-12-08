const data = require('./permissions.data.json')

const MODULE_PERMISSIONS = data.modules
const ACTION_PERMISSIONS = data.actions

const canAccessModule = (role, moduleId) => {
  if (!role) return false
  if (role === 'admin_owner') return true
  const allowed = MODULE_PERMISSIONS[moduleId] || []
  return allowed.includes(role)
}

const canPerformAction = (userOrRole, actionKey) => {
  const role = typeof userOrRole === 'string' ? userOrRole : userOrRole && userOrRole.role
  if (!role) return false
  const allowed = ACTION_PERMISSIONS[actionKey] || []
  return allowed.includes(role)
}

const getDefaultTabForRole = (role) => {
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

module.exports = {
  MODULE_PERMISSIONS,
  ACTION_PERMISSIONS,
  canAccessModule,
  canPerformAction,
  getDefaultTabForRole
}
