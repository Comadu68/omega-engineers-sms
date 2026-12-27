# SCRUM-16 / US-JC-01: Customer Intake Validation and Duplicate Warning

## Problem statement

Previously, customer registration accepted missing or whitespace-only names and phone numbers, rejected or mishandled Sinhala names, and stored phone numbers in whatever format the user typed (`077 123 4567`, `+94 77 123 4567`, `0094...`). That created duplicate customer profiles, split vehicle records across entries, and left staff with no way to distinguish an accidental duplicate from a shared family or fleet number.

## Implemented behavior

### Input validation
Both `customerService.cjs` and `src/renderer/utils/customerValidation.js` enforce the same rules:
- `fullName` must be non-empty after trimming. It accepts English (Latin) letters, Sinhala characters (`\p{L}`, `\p{M}` in `\u0D80-\u0DFF`), spaces, periods, hyphens, and apostrophes, and rejects digits or symbols such as `123` or `$$$`.
- `phone` is required and normalized to Sri Lankan 10-digit format.
- Optional `alternatePhone` uses the same Sri Lankan normalization when provided.
- Optional `email` is validated against a standard email regex when provided.

### Sri Lankan phone normalization
`src/main/utils/phoneUtils.cjs` strips spaces, hyphens, periods, and parentheses, then converts supported prefixes to the canonical 10-digit `0XXXXXXXXX` format:
- Local 10-digit format starting with `0` (for example `077 123 4567` or `011-234-5678`)
- `+94` prefix (`+94 77 123 4567`, `+94 (0) 77 123 4567`)
- `0094` prefix (`0094 77 123 4567`)
- `94` prefix without plus (`94771234567`)

### Non-destructive duplicate detection
A deterministic SQLite function `normalize_phone` is registered on every database connection (`src/database/db.cjs`). Duplicate lookups use parameterized SQL and compare normalized values so legacy formatted records are still detected without rewriting historical rows. Updates exclude the record being edited (`id != ?`). No blanket `UNIQUE` constraint was added on `phone` because shared family and corporate fleet numbers are valid business cases.

### Duplicate warning and override flow
When a create or update matches an existing customer's normalized phone and `allowDuplicatePhone` is not set, the service returns `{ duplicateWarning: true, isDuplicate: true, duplicates: [...] }` without writing to SQLite. The UI displays matching profiles (vehicle count, job history, phones, address) with three choices:
- "Use Existing Customer" closes the form and opens the existing customer profile.
- "Create / Save Anyway (Shared Phone)" retries with `allowDuplicatePhone: true` to record a separate profile.
- "Cancel & Edit Phone" returns to the form to fix a typo.

Saving a profile without changing its normalized phone succeeds with no self-warning. Changing to another customer's phone triggers the warning unless confirmed. Invalid edits fail without changing stored records.

### Quick search
Search handles English names, Sinhala names, email addresses, and vehicle registration numbers. When the query looks like a Sri Lankan phone number, it matches both the normalized form and raw text so typing `+94 71 234 5678` finds `0712345678` and legacy formatted rows.

## Assumptions

1. Sri Lankan mobile codes (`070`, `071`, `072`, `074`, `075`, `076`, `077`, `078`) and fixed-line area codes (`011`, `021-027`, `031-038`, `041`, `045`, `047`, `051-057`, `063-067`, `081`, `091`) contain 9 digits after the leading `0` (10 digits total).
2. Shared numbers are handled through a warning plus explicit confirmation instead of a hard `UNIQUE` constraint.

## Verification

Run the focused acceptance suite and the full integration suite:

```powershell
node tests/customer-validation.test.cjs
node tests/integration.test.cjs
npm run build
```

Summary of test coverage in `tests/customer-validation.test.cjs`:
1. Valid Sinhala and English names with local, `+94`, and `0094` phones save properly.
2. Empty, whitespace-only, and malformed inputs are rejected with no writes.
3. Local and international formats match the same existing record, including legacy formatting.
4. Duplicates are blocked by default; explicit override permits a shared-phone record.
5. Self-updates pass without warnings; switching to another customer's phone triggers a warning.
6. Invalid updates leave the original record unchanged.
7. Vehicle relationships and multi-criteria quick search continue to work.

## Manual UI checklist

| Step | Action | Expected result | Sample data |
|---|---|---|---|
| 1 | Open Customers and click `+ Add New Customer` | Modal opens with empty fields | N/A |
| 2 | Submit blank name or invalid phone (`07712`) | Submission blocked with inline field errors | Name: `   `, Phone: `07712` |
| 3 | Enter Sinhala name and spaced local phone | Profile created with canonical `0771234567` | `කමල් පෙරේරා`, `077 123 4567` |
| 4 | Enter another name with `+94 77 123 4567` | Warning dialog shows existing `කමල් පෙරේරා` record | `සුනිල් පෙරේරා`, `+94 77 123 4567` |
| 5 | Click "Use Existing Customer" | Modal closes and opens `කමල් පෙරේරා` without creating a row | ID 1 |
| 6 | Repeat with `+94 77 123 4567` and click "Create / Save Anyway (Shared Phone)" | Creates distinct `සුනිල් පෙරේරා` record | `0771234567` |
| 7 | Edit `කමල් පෙරේරා` address without changing phone | Saves with no duplicate warning | `නියම්ගම්දොර` |
| 8 | Search `කමල්` or `+94 77 123 4567` | Returns matching records | Both shared-phone rows |

## Demo walkthrough

1. Register `කමල් පෙරේරා` with phone `077 123 4567` and verify the saved profile displays `0771234567`.
2. Attempt to register `චමින්ද පෙරේරා` with `+94 77 123 4567` and observe the duplicate warning showing `කමල් පෙරේරා`.
3. Click "Use Existing Customer" to switch directly to the existing profile.
4. Repeat and choose "Create / Save Anyway (Shared Phone)" to confirm legitimate shared-phone creation.
5. Search `+94 77 123 4567` to verify both matching records appear.

## Contribution note

Added `src/main/utils/phoneUtils.cjs`, the `normalize_phone` SQLite function in `src/database/db.cjs`, duplicate-detection and override handling in `customerService.cjs`, inline validation and duplicate resolution in `Customers.jsx`, and `tests/customer-validation.test.cjs`.
