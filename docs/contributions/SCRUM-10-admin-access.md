# SCRUM-10 / US-UM-01: Enforce Admin-Only User Management

## Issue and scope

Jira key: `SCRUM-10` (`US-UM-01: Admin creates user accounts & roles`).

Before this change, the baseline app already had the SQLite `users` table (`admin_owner`, `receptionist_service_advisor`, `mechanic`, `inventory_billing`), PBKDF2 hashing, and user-management IPC handlers (`auth:getUsers`, `auth:createUser`, `auth:updateUser`, `auth:changePassword`). However, those handlers did not bind sessions to `webContents` or check the caller's live role in SQLite. On the frontend, `Settings.jsx` called `window.omega.auth.getUsers()` for every role, and logout only cleared React state.

This contribution covers main-process session binding per `webContents`, database-backed `admin_owner` checks on user-management IPC and service methods, password reset and self-service change rules, last-active-owner protection, logout IPC wiring, and Settings UI gating for staff management.

## Changes implemented

1. Main-process session state (`src/main/ipc/auth.ipc.cjs`, `src/main/main.cjs`): Sessions are stored in memory keyed by `event.sender` (`webContents`) and created only after successful `auth:login` or first-run `auth:setupAdmin`. Any prior session on that sender is cleared before attempting login. `auth:logout` and `webContents` `'destroyed'` / `BrowserWindow` `'closed'` events remove the session.

2. Database-backed caller checks (`src/main/services/authService.cjs`, `src/main/ipc/auth.ipc.cjs`): `getAuthenticatedCaller` and `requireAdminCaller` load the caller from SQLite using the session's `userId` and ignore any renderer-supplied `userId`, `callerUserId`, `role`, or `currentUser` fields. Each protected call re-checks `is_active === 1` and `role === 'admin_owner'`, evicting stale sessions if an account is demoted or deactivated.

3. Admin-only staff management and role validation (`src/main/services/authService.cjs`): `getUsers`, `createUser`, and `updateUser` require an active `admin_owner`. Roles are validated against `admin_owner`, `receptionist_service_advisor`, `mechanic`, and `inventory_billing` before any write.

4. Password reset and self-service policy (`src/main/services/authService.cjs`, `src/preload/preload.cjs`): The unrestricted `{ id, newPassword }` endpoint was removed. Active admins can reset any account's password (minimum 4 characters). Non-admin users can only change their own password (`targetId === caller.id`) and must provide a valid `currentPassword` checked via timing-safe PBKDF2 comparison.

5. First-run setup and last-active-owner guard (`src/main/services/authService.cjs`): `setupAdmin` runs without a session only while `COUNT(*) FROM users` is `0`. `updateUser` blocks demoting or deactivating the last active `admin_owner`.

6. Preload logout API and Settings gating (`src/preload/preload.cjs`, `src/renderer/App.jsx`, `src/renderer/pages/Settings.jsx`): Exposed `window.omega.auth.logout()` through `contextBridge` and wired `App.jsx` `handleLogout` to it. Updated `fetchSettingsScreenData` in `Settings.jsx` so non-admins never call `auth.getUsers()`, hiding the staff table and `+ Add User` while showing a self-service password modal that requires `currentPassword`.

## Verification

Run the acceptance suite and integration suite against disposable temporary databases:

```powershell
node tests/auth-admin-access.test.cjs
node tests/integration.test.cjs
```

Run the production build and full test suite:

```powershell
npm run build
npm run test:all
```

Covered scenarios in `tests/auth-admin-access.test.cjs`:
- First-run owner setup succeeds once and binds the session; later calls fail.
- Failed login clears any prior session; window destruction removes the session.
- Active admins can create, update, and deactivate staff accounts.
- Unauthenticated callers and non-admin roles are blocked from protected operations even with forged role or user ID payloads.
- Invalid role strings are rejected without database writes.
- Logout removes the session; re-login restores access.
- Demoted or deactivated admin sessions lose access immediately.
- The last active `admin_owner` cannot be demoted or deactivated.
- Admin reset and self-service password change rules are enforced.
- Non-admin Settings loads without requesting staff account records.

## Walkthrough

1. Sign in as `admin_owner`, open Settings > Staff User Management, click `+ Add User`, create `mech_kasun` (`mechanic`), and submit. `auth:createUser` verifies the caller's session in SQLite, hashes the password with PBKDF2, inserts the row, and logs the action.
2. Sign in as `mech_kasun` and open Settings. The staff table and `+ Add User` button are hidden, and `auth:getUsers` is never called. Direct IPC attempts with forged `{ role: 'admin_owner', userId: 1 }` payloads are rejected with `Access denied: Administrator privileges are required.`.
3. Click Logout. `window.omega.auth.logout()` removes the `webContents` session in the main process and logs the logout event. Subsequent protected IPC calls fail with `Authentication required. Please sign in.` until sign-in occurs again.

## Contribution note

The baseline schema, PBKDF2 helpers, and React screens existed in the team repository before this task. This change added `webContents` session tracking, live database authorization checks on `auth:*` handlers, password policy rules, last-active-owner protection, logout IPC wiring, non-admin Settings gating, and `tests/auth-admin-access.test.cjs`.
