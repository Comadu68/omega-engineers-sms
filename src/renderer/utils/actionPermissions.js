import { canPerformAction as sharedCanPerformAction } from './permissions'

/**
 * Re-export action-level UI permissions from ./permissions.
 */
export const canPerformAction = (userOrRole, actionKey) =>
  sharedCanPerformAction(userOrRole, actionKey)
