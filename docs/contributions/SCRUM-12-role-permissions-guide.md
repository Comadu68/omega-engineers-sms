# SCRUM-12 / US-UM-03: Role Permissions by Module

Course: EER4189 Software Design in Group, Omega Engineers Service Station (SSMS).
Jira issue: `SCRUM-12` (`US-UM-03: Configure role permissions by module`).

## Background

The SQLite `users` table defines four roles (`src/database/schema.sql`):
1. `admin_owner`
2. `receptionist_service_advisor`
3. `mechanic`
4. `inventory_billing`

Earlier revisions enforced authentication in `authService.cjs`, but `Sidebar.jsx` and `App.jsx` rendered every navigation tab regardless of role, and backend IPC handlers for reports, backups, and expenses did not verify caller permissions.

## Module permission matrix

The canonical permission map is maintained in `src/shared/permissions.cjs` and reused by `src/renderer/utils/permissions.js`.

| Module ID | Display name | `admin_owner` | `receptionist_service_advisor` | `mechanic` | `inventory_billing` |
| :--- | :--- | :---: | :---: | :---: | :---: |
| `dashboard` | Dashboard Overview | Full | Reception view | Technician view | Billing view |
| `jobcards` | Job Cards and Tasks | Full | Create and view | View and update tasks | Issue parts |
| `appointments` | Appointments and Calendar | Full | Full booking | Denied | Denied |
| `customers` | Customers and Vehicles | Full | Full intake | Denied | View only |
| `inventory` | Spare Parts Inventory | Full | Denied | Denied | Full |
| `suppliers` | Parts Suppliers | Full | Denied | Denied | Full |
| `mechanics` | Workshop Mechanics | Full | View availability | View roster | Denied |
| `invoices` | Billing and Payments | Full | Denied | Denied | Full |
| `reports` | Financial and Sales Reports | Full | Denied | Denied | Denied |
| `settings` | System Settings and Backup | Full | Self password only | Self password only | Self password only |

## Implementation summary

1. Centralized permissions (`src/shared/permissions.cjs`, `src/renderer/utils/permissions.js`): Defines module access lists, `canAccessModule(role, moduleId)`, action-level checks (`canPerformAction`), and `getDefaultTabForRole(role)`.
2. Sidebar filtering (`src/renderer/components/Sidebar.jsx`): Filters navigation items through `canAccessModule(currentUser?.role, item.id)` so users only see allowed screens.
3. Route and quick-action guards (`src/renderer/App.jsx`): Redirects or shows an access-restricted state if `activeTab` is not permitted for the active role, and blocks unauthorized quick actions (`new_appointment`, `new_job`).
4. Main-process IPC guards (`src/main/ipc/access.cjs`, `src/main/ipc/*.ipc.cjs`): Every protected IPC channel resolves the caller from the window's main-process session and checks the role allow-list against SQLite before invoking service logic.
5. Automated tests (`tests/role-permissions.test.cjs`, `tests/ipc-authorization.test.cjs`): Verifies the module matrix, default landing screens, unauthorized rejection, and static coverage of IPC handler authorization.

## Verification

```powershell
node tests/role-permissions.test.cjs
node tests/ipc-authorization.test.cjs
```

## Acceptance criteria

- Sidebar navigation only shows modules allowed for the signed-in role.
- Direct navigation to restricted screens falls back to the role's default view or displays an access-restricted message.
- Reports and backup/restore are restricted to `admin_owner`.
- `tests/role-permissions.test.cjs` and `tests/ipc-authorization.test.cjs` pass.
