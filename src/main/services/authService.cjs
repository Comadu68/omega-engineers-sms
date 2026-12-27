const crypto = require('crypto')
const dbHelper = require('../../database/db.cjs')
const permissions = require('../../shared/permissions.cjs')
const keyManager = require('./keyManager.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')

const MIN_PASSWORD_LENGTH = 8
const MAX_FAILED_LOGINS = 5
const LOGIN_WINDOW_MS = 15 * 60 * 1000
const LOGIN_LOCK_MS = 60 * 1000
const loginAttempts = new Map()

let currentSessionUser = null

const resetLoginThrottle = () => {
  loginAttempts.clear()
}

const getCurrentUser = () => currentSessionUser

const setCurrentUser = (user) => {
  currentSessionUser = user
}

const logout = () => {
  currentSessionUser = null
}

const ALLOWED_ROLES = Object.freeze([
  'admin_owner',
  'receptionist_service_advisor',
  'mechanic',
  'inventory_billing'
])

const hashPassword = (password, salt = null) => {
  const passwordSalt = salt || crypto.randomBytes(16).toString('hex')
  const derivedKey = crypto.pbkdf2Sync(password, passwordSalt, 100000, 64, 'sha512').toString('hex')
  return `${passwordSalt}:${derivedKey}`
}

const verifyPassword = (password, storedHash) => {
  if (typeof password !== 'string' || !password || !storedHash || !storedHash.includes(':')) return false
  const [salt, key] = storedHash.split(':')
  if (!salt || !key) return false
  const checkKey = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex')
  const keyBuf = Buffer.from(key, 'hex')
  const checkBuf = Buffer.from(checkKey, 'hex')
  if (keyBuf.length !== checkBuf.length) return false
  return crypto.timingSafeEqual(keyBuf, checkBuf)
}

const extractTrustedCallerId = (callerContext) => {
  if (typeof callerContext === 'number' || typeof callerContext === 'string') {
    return Number(callerContext)
  }
  if (callerContext && typeof callerContext === 'object') {
    if (callerContext.callerUserId !== undefined && callerContext.callerUserId !== null) {
      return Number(callerContext.callerUserId)
    }
    if (callerContext.userId !== undefined && callerContext.userId !== null) {
      return Number(callerContext.userId)
    }
    if (callerContext.id !== undefined && callerContext.id !== null) {
      return Number(callerContext.id)
    }
  }
  return null
}

const getAuthenticatedCaller = (callerContext) => {
  const callerId = extractTrustedCallerId(callerContext)
  if (!Number.isInteger(callerId) || callerId <= 0) {
    throw new Error('Authentication required. Please sign in.')
  }

  const user = dbHelper.queryOne(
    `SELECT id, username, display_name AS displayName, role, is_active AS isActive
     FROM users WHERE id = ?`,
    [callerId]
  )

  if (!user) {
    throw new Error('Authentication required: user account no longer exists.')
  }

  if (Number(user.isActive) !== 1) {
    throw new Error('Account is inactive. Please contact your administrator.')
  }

  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    isActive: Number(user.isActive)
  }
}

/**
 * @deprecated do not call from IPC; use src/main/ipc/access.cjs authorize(event, allowed).
 * Retained for legacy unit/RBAC tests that exercise service-level caller checks directly.
 */
const requireAdminCaller = (callerContext = null) => {
  let caller = null
  if (callerContext) {
    caller = getAuthenticatedCaller(callerContext)
  } else if (currentSessionUser && currentSessionUser.id) {
    caller = getAuthenticatedCaller({ id: currentSessionUser.id })
  } else {
    caller = currentSessionUser
  }

  if (!caller || !caller.role) {
    throw new Error('Access denied: Authentication required.')
  }
  if (caller.role !== 'admin_owner') {
    throw new Error(`Access denied: Administrator role required (current: ${caller.role}).`)
  }
  return caller
}

/**
 * @deprecated do not call from IPC; use src/main/ipc/access.cjs authorize(event, allowed).
 * Retained for legacy unit/RBAC tests that exercise service-level role checks directly.
 */
const requireRole = (allowedRoles = [], callerContext = null) => {
  let user = null
  if (callerContext) {
    user = getAuthenticatedCaller(callerContext)
  } else if (currentSessionUser && currentSessionUser.id) {
    user = getAuthenticatedCaller({ id: currentSessionUser.id })
  } else {
    user = currentSessionUser
  }

  if (!user || !user.role) {
    throw new Error('Access denied: Authentication required.')
  }
  if (user.role === 'admin_owner') {
    return user
  }
  if (!allowedRoles.includes(user.role)) {
    throw new Error(`Access denied: Unauthorized role (${user.role}). Required: ${allowedRoles.join(', ')}`)
  }
  return user
}

const isFirstRun = () => {
  const countRow = dbHelper.queryOne('SELECT COUNT(*) AS count FROM users')
  return !countRow || countRow.count === 0
}

const setupAdmin = (payload = {}) => {
  const userCount = dbHelper.queryOne('SELECT COUNT(*) AS count FROM users')
  if (userCount && userCount.count > 0) {
    throw new Error('Owner account is already configured.')
  }

  const { username, password, displayName } = payload || {}
  if (
    typeof username !== 'string' || !username.trim() ||
    typeof password !== 'string' || !password ||
    typeof displayName !== 'string' || !displayName.trim()
  ) {
    throw new Error('Username, password, and display name are required.')
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }

  return dbHelper.runTransaction(() => {
    const currentCount = dbHelper.queryOne('SELECT COUNT(*) AS count FROM users')
    if (currentCount && currentCount.count > 0) {
      throw new Error('Owner account is already configured.')
    }

    const cleanUsername = username.trim()
    const cleanDisplayName = displayName.trim()
    const passwordHash = hashPassword(password)
    const result = dbHelper.runSql(
      `INSERT INTO users (username, password_hash, display_name, role, is_active)
       VALUES (?, ?, ?, 'admin_owner', 1)`,
      [cleanUsername, passwordHash, cleanDisplayName]
    )

    const newUserId = Number(result.lastInsertRowid)
    logAudit({
      userId: newUserId,
      action: 'setup_owner',
      entityType: 'users',
      entityId: String(newUserId),
      details: { username: cleanUsername, role: 'admin_owner' }
    })

    const adminUser = {
      id: newUserId,
      username: cleanUsername,
      displayName: cleanDisplayName,
      role: 'admin_owner',
      isActive: 1
    }
    currentSessionUser = adminUser
    return adminUser
  })
}

const recordFailedLogin = (lowerUsername, matchedUser) => {
  const now = Date.now()
  const existing = loginAttempts.get(lowerUsername)
  let next
  if (!existing || now - existing.firstAttemptAt > LOGIN_WINDOW_MS) {
    next = { count: 1, firstAttemptAt: now, lockedUntil: 0 }
  } else {
    next = { ...existing, count: existing.count + 1 }
  }

  if (next.count >= MAX_FAILED_LOGINS) {
    next.lockedUntil = now + LOGIN_LOCK_MS
    try {
      logAudit({
        userId: matchedUser ? matchedUser.id : null,
        action: 'login_locked',
        entityType: 'users',
        entityId: matchedUser ? String(matchedUser.id) : lowerUsername,
        details: { username: lowerUsername, attempts: next.count, lockSeconds: 60 }
      })
    } catch (_) {}
  }

  loginAttempts.set(lowerUsername, next)
}

const login = (credentials = {}) => {
  const { username, password } = credentials || {}
  if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
    throw new Error('Username and password are required.')
  }

  const cleanUsername = username.trim()
  const lowerUsername = cleanUsername.toLowerCase()
  const attempt = loginAttempts.get(lowerUsername)
  const now = Date.now()
  if (attempt && attempt.lockedUntil && now < attempt.lockedUntil) {
    const remainingSec = Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000))
    throw new Error(`Too many failed login attempts. Please try again in ${remainingSec} seconds.`)
  }
  if (attempt && attempt.lockedUntil && now >= attempt.lockedUntil) {
    loginAttempts.delete(lowerUsername)
  }

  const user = dbHelper.queryOne(
    'SELECT * FROM users WHERE username = ?',
    [cleanUsername]
  )

  if (!user) {
    recordFailedLogin(lowerUsername, null)
    throw new Error('Invalid username or password.')
  }

  if (Number(user.is_active) !== 1) {
    throw new Error('Account is inactive. Please contact your administrator.')
  }

  const isValid = verifyPassword(password, user.password_hash)
  if (!isValid) {
    recordFailedLogin(lowerUsername, user)
    throw new Error('Invalid username or password.')
  }

  loginAttempts.delete(lowerUsername)

  // Update audit log
  logAudit({
    userId: user.id,
    action: 'login',
    entityType: 'users',
    entityId: String(user.id),
    details: { username: user.username, role: user.role }
  })

  const sessionUser = {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    role: user.role,
    isActive: user.is_active
  }
  currentSessionUser = sessionUser
  return sessionUser
}

const recordLogoutAudit = (userId) => {
  const numericId = Number(userId)
  if (!Number.isInteger(numericId) || numericId <= 0) return
  try {
    const existing = dbHelper.queryOne('SELECT id, username, role FROM users WHERE id = ?', [numericId])
    if (existing) {
      logAudit({
        userId: existing.id,
        action: 'logout',
        entityType: 'users',
        entityId: String(existing.id),
        details: { username: existing.username, role: existing.role }
      })
    }
  } catch (_) {}
}

const getUsers = (callerContext) => {
  requireAdminCaller(callerContext)

  const rows = dbHelper.queryAll(
    `SELECT id, username, display_name AS displayName, role, is_active AS isActive,
            created_at AS createdAt, updated_at AS updatedAt
     FROM users ORDER BY id ASC`
  )
  return rows
}

const createUser = (payload = {}, callerContext) => {
  const caller = requireAdminCaller(callerContext)

  const { username, password, displayName, role } = payload || {}
  if (
    typeof username !== 'string' || !username.trim() ||
    typeof password !== 'string' || !password ||
    typeof displayName !== 'string' || !displayName.trim() ||
    typeof role !== 'string' || !role
  ) {
    throw new Error('All fields are required.')
  }

  if (!ALLOWED_ROLES.includes(role)) {
    throw new Error('Invalid role specified.')
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }

  const cleanUsername = username.trim()
  const cleanDisplayName = displayName.trim()

  const existing = dbHelper.queryOne('SELECT id FROM users WHERE username = ?', [cleanUsername])
  if (existing) {
    throw new Error('Username is already taken.')
  }

  const passwordHash = hashPassword(password)
  const result = dbHelper.runSql(
    `INSERT INTO users (username, password_hash, display_name, role, is_active)
     VALUES (?, ?, ?, ?, 1)`,
    [cleanUsername, passwordHash, cleanDisplayName, role]
  )

  const createdId = Number(result.lastInsertRowid)
  logAudit({
    userId: caller.id,
    action: 'create_user',
    entityType: 'users',
    entityId: String(createdId),
    details: { username: cleanUsername, role }
  })

  return {
    id: createdId,
    username: cleanUsername,
    displayName: cleanDisplayName,
    role,
    isActive: 1
  }
}

const updateUser = (id, data = {}, callerContext) => {
  const caller = requireAdminCaller(callerContext)

  const targetId = Number(id)
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new Error('Valid user ID is required.')
  }

  const existing = dbHelper.queryOne(
    'SELECT id, username, display_name, role, is_active FROM users WHERE id = ?',
    [targetId]
  )
  if (!existing) {
    throw new Error('User not found.')
  }

  const { displayName, role, isActive } = data || {}

  let nextDisplayName = existing.display_name
  if (displayName !== undefined && displayName !== null) {
    if (typeof displayName !== 'string' || !displayName.trim()) {
      throw new Error('Display name cannot be empty.')
    }
    nextDisplayName = displayName.trim()
  }

  let nextRole = existing.role
  if (role !== undefined && role !== null) {
    if (typeof role !== 'string' || !ALLOWED_ROLES.includes(role)) {
      throw new Error('Invalid role specified.')
    }
    nextRole = role
  }

  let nextIsActive = Number(existing.is_active)
  if (isActive !== undefined && isActive !== null) {
    if (isActive === true || isActive === 1 || isActive === '1') {
      nextIsActive = 1
    } else if (isActive === false || isActive === 0 || isActive === '0') {
      nextIsActive = 0
    } else {
      throw new Error('Invalid account status specified.')
    }
  }

  return dbHelper.runTransaction(() => {
    const currentTarget = dbHelper.queryOne(
      'SELECT id, username, display_name, role, is_active FROM users WHERE id = ?',
      [targetId]
    )
    if (!currentTarget) {
      throw new Error('User not found.')
    }

    const isCurrentlyActiveOwner =
      currentTarget.role === 'admin_owner' && Number(currentTarget.is_active) === 1
    const willRemainActiveOwner =
      nextRole === 'admin_owner' && nextIsActive === 1

    if (isCurrentlyActiveOwner && !willRemainActiveOwner) {
      const otherActiveOwners = dbHelper.queryOne(
        "SELECT COUNT(*) AS count FROM users WHERE role = 'admin_owner' AND is_active = 1 AND id != ?",
        [targetId]
      )
      if (!otherActiveOwners || otherActiveOwners.count === 0) {
        throw new Error('Cannot demote or deactivate the last active administrator/owner account.')
      }
    }

    if (targetId === caller.id) {
      if (nextIsActive === 0) {
        throw new Error('You cannot deactivate your own currently authenticated account.')
      }
      if (nextRole !== currentTarget.role) {
        throw new Error('You cannot change your own role while signed in.')
      }
    }

    dbHelper.runSql(
      `UPDATE users
       SET display_name = ?,
           role = ?,
           is_active = ?,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [nextDisplayName, nextRole, nextIsActive, targetId]
    )

    if (currentSessionUser && currentSessionUser.id === targetId) {
      if (nextIsActive === 0) {
        currentSessionUser = null
      } else {
        currentSessionUser.role = nextRole
        currentSessionUser.displayName = nextDisplayName
        currentSessionUser.isActive = nextIsActive
      }
    }

    logAudit({
      userId: caller.id,
      action: 'update_user',
      entityType: 'users',
      entityId: String(targetId),
      details: {
        displayName: nextDisplayName,
        role: nextRole,
        isActive: nextIsActive
      }
    })

    return dbHelper.queryOne(
      `SELECT id, username, display_name AS displayName, role, is_active AS isActive
       FROM users WHERE id = ?`,
      [targetId]
    )
  })
}

const changePassword = (id, newPassword, options = {}) => {
  const caller = getAuthenticatedCaller(options)
  const currentPassword =
    options && typeof options === 'object' ? options.currentPassword : undefined

  const targetId = id !== undefined && id !== null ? Number(id) : caller.id
  if (!Number.isInteger(targetId) || targetId <= 0) {
    throw new Error('Valid user ID is required.')
  }

  const isSelfTarget = targetId === caller.id
  const isAdminCaller = caller.role === 'admin_owner'

  if (!isAdminCaller && !isSelfTarget) {
    throw new Error("Access denied: Only an administrator can reset another user's password.")
  }

  if (isSelfTarget && (typeof currentPassword !== 'string' || !currentPassword)) {
    throw new Error('Current password is required to change your own password.')
  }

  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }

  const targetUser = dbHelper.queryOne(
    'SELECT id, username, password_hash, is_active FROM users WHERE id = ?',
    [targetId]
  )
  if (!targetUser) {
    throw new Error('User not found.')
  }

  if (isSelfTarget) {
    const callerRow = dbHelper.queryOne('SELECT password_hash FROM users WHERE id = ?', [caller.id])
    if (!callerRow || !verifyPassword(String(currentPassword || ''), callerRow.password_hash)) {
      throw new Error('Current password is incorrect.')
    }
  }

  const passwordHash = hashPassword(newPassword)
  dbHelper.runSql(
    'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [passwordHash, targetId]
  )

  logAudit({
    userId: caller.id,
    action: 'change_password',
    entityType: 'users',
    entityId: String(targetId),
    details: { targetUserId: targetId, selfService: isSelfTarget && !isAdminCaller }
  })

  return { success: true }
}

/**
 * Step-up password verification for screen unlock or high-risk admin operations.
 * Shares login throttling to block brute-force guessing against active sessions.
 */
const verifyUserPassword = (userId, password, { purpose = 'step_up' } = {}) => {
  const numericId = Number(userId)
  if (!Number.isInteger(numericId) || numericId <= 0) {
    throw new Error('Authentication required. Please sign in.')
  }
  if (typeof password !== 'string' || !password) {
    throw new Error('Password confirmation is required.')
  }

  const user = dbHelper.queryOne(
    `SELECT id, username, display_name AS displayName, role, is_active AS isActive, password_hash AS passwordHash
     FROM users WHERE id = ?`,
    [numericId]
  )
  if (!user) {
    throw new Error('User account no longer exists.')
  }
  if (Number(user.isActive) !== 1) {
    throw new Error('Account is inactive.')
  }

  const lowerUsername = String(user.username).toLowerCase()
  const attempt = loginAttempts.get(lowerUsername)
  const now = Date.now()
  if (attempt && attempt.lockedUntil && now < attempt.lockedUntil) {
    const remainingSec = Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000))
    throw new Error(`Too many failed password attempts. Please try again in ${remainingSec} seconds.`)
  }
  if (attempt && attempt.lockedUntil && now >= attempt.lockedUntil) {
    loginAttempts.delete(lowerUsername)
  }

  if (!verifyPassword(password, user.passwordHash)) {
    recordFailedLogin(lowerUsername, user)
    try {
      logAudit({
        userId: user.id,
        action: 'step_up_auth_failed',
        entityType: 'users',
        entityId: String(user.id),
        details: { purpose }
      })
    } catch (_) {}
    throw new Error('Incorrect password. Verification failed.')
  }

  loginAttempts.delete(lowerUsername)
  return {
    id: user.id,
    username: user.username,
    displayName: user.displayName,
    role: user.role,
    isActive: Number(user.isActive)
  }
}

const verifyAdminPassword = (callerUserId, password, { purpose = 'admin_step_up' } = {}) => {
  const verified = verifyUserPassword(callerUserId, password, { purpose })
  if (verified.role !== 'admin_owner') {
    throw new Error('Access denied: Administrator privileges are required.')
  }
  return verified
}

const resetPasswordWithRecoveryKey = (payload = {}) => {
  const { username, recoveryKey, newPassword } = payload || {}
  if (typeof username !== 'string' || !username.trim()) {
    throw new Error('Username is required.')
  }
  if (typeof recoveryKey !== 'string' || !recoveryKey.trim()) {
    throw new Error('Recovery Key is required.')
  }
  if (typeof newPassword !== 'string' || newPassword.length < MIN_PASSWORD_LENGTH) {
    throw new Error(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
  }

  const cleanUsername = username.trim()
  const lowerUsername = cleanUsername.toLowerCase()
  const attempt = loginAttempts.get(lowerUsername)
  const now = Date.now()
  if (attempt && attempt.lockedUntil && now < attempt.lockedUntil) {
    const remainingSec = Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000))
    throw new Error(`Too many failed attempts. Please try again in ${remainingSec} seconds.`)
  }
  if (attempt && attempt.lockedUntil && now >= attempt.lockedUntil) {
    loginAttempts.delete(lowerUsername)
  }

  const user = dbHelper.queryOne(
    'SELECT id, username, display_name, role, is_active FROM users WHERE username = ?',
    [cleanUsername]
  )
  if (!user) {
    recordFailedLogin(lowerUsername, null)
    throw new Error('Invalid username or Recovery Key.')
  }
  if (Number(user.is_active) !== 1) {
    throw new Error('Account is inactive. Please contact your administrator.')
  }
  if (user.role !== 'admin_owner') {
    throw new Error(
      'Only the Station Owner account can reset a password with the Recovery Key. Staff members should ask an administrator to reset their password in Settings → Staff Accounts.'
    )
  }

  const dbDir = dbHelper.getCurrentDbDir()
  if (!dbDir) {
    throw new Error('Offline Recovery Key reset is unavailable for in-memory databases.')
  }

  const { dekFingerprint, recoveryEnvelope } = keyManager.getRecoveryEnvelope(dbDir)
  try {
    const unwrappedDek = keyManager.unwrapDekWithRecoveryKey(recoveryKey, recoveryEnvelope)
    if (keyManager.computeDekFingerprint(unwrappedDek) !== dekFingerprint) {
      throw new Error('Recovery Key fingerprint mismatch.')
    }
  } catch (_) {
    recordFailedLogin(lowerUsername, user)
    try {
      logAudit({
        userId: user.id,
        action: 'password_reset_recovery_failed',
        entityType: 'users',
        entityId: String(user.id),
        details: { username: user.username, method: 'recovery_key' }
      })
    } catch (_) {}
    throw new Error('Invalid Recovery Key. Please check all 26 characters (OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX).')
  }

  loginAttempts.delete(lowerUsername)
  const passwordHash = hashPassword(newPassword)
  dbHelper.runSql(
    'UPDATE users SET password_hash = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?',
    [passwordHash, user.id]
  )

  logAudit({
    userId: user.id,
    action: 'password_reset_recovery_key',
    entityType: 'users',
    entityId: String(user.id),
    details: { username: user.username, method: 'recovery_key' }
  })

  return { success: true, username: user.username }
}

module.exports = {
  ALLOWED_ROLES,
  isFirstRun,
  setupAdmin,
  login,
  logout,
  getCurrentUser,
  setCurrentUser,
  recordLogoutAudit,
  getAuthenticatedCaller,
  requireAdminCaller,
  requireRole,
  MODULE_PERMISSIONS: permissions.MODULE_PERMISSIONS,
  canAccessModule: permissions.canAccessModule,
  getDefaultTabForRole: permissions.getDefaultTabForRole,
  getUsers,
  createUser,
  updateUser,
  changePassword,
  verifyUserPassword,
  verifyAdminPassword,
  resetPasswordWithRecoveryKey,
  hashPassword,
  verifyPassword,
  resetLoginThrottle
}

