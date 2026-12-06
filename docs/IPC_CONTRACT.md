# IPC Contract

Do not expose a generic `ipc.invoke(channel, payload)` function to the renderer.
Expose named APIs only.

Suggested preload surface:

```js
window.omega.auth.login(credentials)
window.omega.auth.logout()
window.omega.customers.list(filters)
window.omega.customers.create(data)
window.omega.customers.update(id, data)
window.omega.vehicles.list(filters)
window.omega.appointments.list(filters)
window.omega.appointments.checkAvailability(data)
window.omega.appointments.create(data)
window.omega.jobs.list(filters)
window.omega.jobs.get(id)
window.omega.jobs.create(data)
window.omega.jobs.updateStatus(id, status, note)
window.omega.jobs.assignMechanic(jobId, mechanicId)
window.omega.inventory.list(filters)
window.omega.inventory.createItem(data)
window.omega.inventory.receiveBatch(data)
window.omega.inventory.consumeForJob(data)
window.omega.invoices.list(filters)
window.omega.invoices.get(id)
window.omega.invoices.getByJob(jobId)
window.omega.invoices.generateFromJob(jobId, options)
window.omega.invoices.voidInvoice(id, reason)
window.omega.payments.record(payload)
window.omega.payments.listByInvoice(invoiceId)
window.omega.expenses.create(data)
window.omega.reports.dailySummary(filters)
window.omega.backup.create()
window.omega.backup.restore(filePath)
window.omega.settings.get()
window.omega.settings.update(data)
```

## Billing & Void / Re-issue Workflow

- **Completion Prerequisite**: `invoices:generateFromJob` only accepts `completed` job cards and excludes any `cancelled` tasks. Generating an invoice does not auto-complete an active job.
- **Admin-Only Void**: `invoices:void` (`window.omega.invoices.voidInvoice(id, reason)`) replaces the legacy `invoices:cancel` channel. It requires an active `admin_owner` session, a non-empty reason (minimum 5 characters), zero recorded payments, and writes a `void_invoice` entry to `audit_log`.
- **Undo / Re-issue Sequence**: Void the unpaid invoice first (`invoices:void`), then cancel the linked Job Card (`jobs:updateStatus` to `cancelled`) if spare parts consumed by FIFO must be restored to inventory.

Every main-process handler must validate input and enforce user-role permissions.
