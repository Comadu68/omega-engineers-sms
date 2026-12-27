# QA Report: Inventory Validation, Negative Tests, and FIFO Rollback

User stories: `SCRUM-24` (`US-INV-01`: stock items, categorization, item masters) and `SCRUM-26` (`US-INV-03`: FIFO stock deduction and batch cost snapshots).

## Summary

QA review of `src/main/services/inventoryService.cjs`, `src/main/services/jobService.cjs`, and `src/renderer/pages/Inventory.jsx` identified six validation and integrity issues:
1. Loose `parseFloat()` accepted partial strings like `'12abc'` and converted them to `12`.
2. `NaN` and `Infinity` were not rejected before writes, or silently fell back to `0` through `Math.max(0, ...)`.
3. Negative prices and reorder levels were clamped to `0` instead of returning an error.
4. Whitespace-only item names, SKUs, and categories passed truthy checks and saved as empty strings.
5. Duplicate SKUs relied on raw SQLite unique-constraint errors instead of clear domain messages.
6. FIFO rollback after a mid-transaction foreign-key failure needed explicit automated coverage.

`tests/inventory-validation.test.cjs` was added to test these cases, and strict validation helpers plus domain checks were applied in both service and UI layers.

## Test case matrix

| Test ID | Name | Input / action | Expected outcome | Result | Status |
|---|---|---|---|---|---|
| TC-INV-01 | Whitespace name rejection | `createItem({ name: '   ' })` | Throws `Item name is required and cannot be empty or whitespace` | Error thrown, 0 rows inserted | PASS |
| TC-INV-02 | Whitespace SKU rejection | `createItem({ name: 'Part', sku: '   ' })` | Throws `SKU / Part number cannot be whitespace-only` | Error thrown, 0 rows inserted | PASS |
| TC-INV-03 | Default field population | `createItem({ name: 'Spark Plug' })` | Generates `INV-xxxx`, category `General Parts`, minStock `5`, price `0` | Defaults applied | PASS |
| TC-INV-04 | Partial number rejection | `createItem({ minimumStockLevel: '12abc' })` | Throws `Minimum stock level must be a valid finite number` | Error thrown, no coercion | PASS |
| TC-INV-05 | Negative price rejection | `createItem({ currentSellingPrice: -150 })` | Throws `Current selling price cannot be negative` | Error thrown | PASS |
| TC-INV-06 | Fractional quantity support | `createItem({ minimumStockLevel: 10.5, currentSellingPrice: 4250.75 })` | Preserves decimal values | Exact values stored | PASS |
| TC-INV-07 | Invalid initial batch qty | `createItem({ initialBatch: { qty: '12abc' } })` | Throws `Initial batch quantity must be a valid finite number` | Batch not created | PASS |
| TC-INV-08 | `receiveBatch` partial qty | `receiveBatch({ receivedQty: '10abc' })` | Throws `Received quantity must be a valid finite number` | Batch not created | PASS |
| TC-INV-09 | `receiveBatch` zero/neg qty | `receivedQty: 0` and `-5` | Throws `Received quantity must be greater than 0` | Error thrown for both | PASS |
| TC-INV-10 | Duplicate batch number | Existing `batchNo` | Throws `Batch number ... is already in use` | Rejected | PASS |
| TC-INV-11 | `consumeFifo` non-numeric | `consumeFifo(jobId, itemId, '5abc')` | Throws `Quantity must be a valid finite number` | Zero stock deducted | PASS |
| TC-INV-12 | Insufficient stock immutability | Consume 20 when stock is 15.5 | Throws `Insufficient stock...`; batches unchanged | Intact | PASS |
| TC-INV-13 | FIFO rollback after mutation | `consumeFifo(999999, itemId, 4)` (invalid job FK) | Batch decrement rolls back on FK failure | Balance restored to 10 | PASS |
| TC-INV-14 | FIFO date and ID ordering | Different and tied `received_at` dates | Depletes oldest date first; ties broken by `id ASC` | B1 (10), B2 (4), B3 (0) | PASS |
| TC-INV-15 | Cost snapshot accuracy | Batches with unit costs 1200 and 1400 | `job_parts` keeps historical cost per batch | 1200 and 1400 recorded | PASS |
| TC-INV-16 | Restore part stock | `restorePartQty(partId)` | Increments batch qty and deletes `job_parts` row | Restored 6 to 10 | PASS |
| TC-INV-17 | Repeated removal guard | Second `restorePartQty(partId)` | Throws `Job part record not found` | Stock stays 10 | PASS |
| TC-INV-18 | Exact stock depletion | Consume exact total balance | Total stock drops to `0` | Remaining is 0 | PASS |
| TC-INV-19 | Low-stock above boundary | Stock 15 > Min 10 | `isLowStock === false` | `false` | PASS |
| TC-INV-20 | Low-stock equal boundary | Stock 10 == Min 10 | `isLowStock === true` | `true` | PASS |
| TC-INV-21 | Low-stock below boundary | Stock 8 < Min 10 | `isLowStock === true` | `true` | PASS |
| TC-INV-22 | Low-stock replenishment | Restore stock from 8 to 13 > 10 | `isLowStock === false` | `false` | PASS |
| TC-INV-23 | Duplicate SKU rejection | Create or update with existing SKU | Throws `SKU / Part number ... is already in use` | Rejected | PASS |
| TC-INV-24 | Missing item/job reference | `jobService.addPart(999999, ...)` | Throws `Job Card not found` | Clean error thrown | PASS |
| TC-INV-25 | Category filter | `list({ category: 'Fluids & Coolants' })` | Returns matching subset | Filtered correctly | PASS |

## Defects fixed

### 1. Loose `parseFloat` coercion
Before:
```javascript
Math.max(0, parseFloat(minimumStockLevel) || 0)
parseFloat(receivedQty)
```
Strings like `'12abc'` became `12`, `NaN` silently became `0`, and `-50` became `0`.

After:
```javascript
const parseStrictNumber = (val, fieldName) => {
  if (val === null || val === undefined) throw new Error(`${fieldName} is required.`)
  if (typeof val === 'boolean') throw new Error(`${fieldName} must be a valid number, not a boolean.`)
  if (typeof val === 'string') {
    const trimmed = val.trim()
    if (trimmed === '') throw new Error(`${fieldName} cannot be empty.`)
    const num = Number(trimmed)
    if (!Number.isFinite(num)) throw new Error(`${fieldName} must be a valid finite number.`)
    return num
  }
  if (typeof val === 'number') {
    if (!Number.isFinite(val)) throw new Error(`${fieldName} must be a valid finite number.`)
    return val
  }
  throw new Error(`${fieldName} must be a valid number.`)
}
```

### 2. Whitespace-only item names and SKUs
Before:
```javascript
if (!name) throw new Error('Item name is required.')
```
`'   '` was truthy and saved as an empty string after trimming.

After:
```javascript
const validateItemName = (name) => {
  if (name === undefined || name === null || typeof name !== 'string' || !name.trim()) {
    throw new Error('Item name is required and cannot be empty or whitespace.')
  }
  return name.trim()
}
```

### 3. Duplicate SKU check in `createItem`
Previously relied on SQLite's constraint error directly. `validateSku` now checks existing records and throws `SKU / Part number "<sku>" is already in use.`.

### 4. Client-side parity in `Inventory.jsx`
Replaced loose `parseFloat` checks in the Add Item and Receive Stock forms with explicit finite-number and non-negative validation that displays `formError` banners matching the service rules.

## Verification

Run the inventory validation suite and full suite from the repository root:

```powershell
node tests/inventory-validation.test.cjs
node tests/integration.test.cjs
npm run test:all
npm run build
```

Note on native modules: `better-sqlite3-multiple-ciphers` must match the Node ABI running the tests. On Windows development machines, `npm run test:all` uses the project's Electron/Node setup; `tests/inventory-validation.test.cjs` redirects `USERPROFILE` and `HOME` to a temporary directory so real `Documents/Omega Engineers Backups` folders are not touched.

## Demo checklist

1. Receive stock with `'10abc'` or a negative quantity and confirm the form rejects it without inserting a batch.
2. On a job card, issue 10 units of an item with 5 in stock and verify the error and unchanged balance.
3. Receive Batch A (5 units at Rs. 1,000, older date) and Batch B (5 units at Rs. 1,200, newer date), issue 7 units, and verify Batch A drops to 0, Batch B drops to 3, and `job_parts` records two cost snapshot rows.
4. Set minimum stock to `10`, move quantity from `11` to `10`, and confirm the status switches from In Stock to Low Stock, then back when restored.

## Remaining manual checks

- DPI scaling at 1366x768 with 125% and 150% Windows scaling.
- Keyboard navigation (Tab order, Enter submit) in Add Item and Receive Stock modals.
- Search responsiveness above 1,000 SKU items.
