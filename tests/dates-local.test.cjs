const assert = require('assert')
const {
  localDateString,
  todayLocal,
  addDaysLocal,
  addMonthsLocal
} = require('../src/main/utils/dates.cjs')

console.log('--- Starting Local Date Utility Tests (B-06) ---')

// 1. Local midnight UTC trap: new Date(2026, 0, 1) is 2026-01-01 00:00 local time.
// In UTC+5:30 (Sri Lanka), toISOString() would return '2025-12-31T18:30:00.000Z'.
assert.strictEqual(
  localDateString(new Date(2026, 0, 1)),
  '2026-01-01',
  'localDateString must preserve local calendar date without UTC shift'
)

// 2. Day arithmetic across month boundary (non-leap year)
assert.strictEqual(
  addDaysLocal('2026-03-01', -1),
  '2026-02-28',
  'addDaysLocal must step back cleanly across month boundary'
)

// 3. Day arithmetic across leap year boundary
assert.strictEqual(
  addDaysLocal('2024-03-01', -1),
  '2024-02-29',
  'addDaysLocal must handle leap year February'
)

// 4. Forward day arithmetic across year boundary
assert.strictEqual(
  addDaysLocal('2026-12-31', 1),
  '2027-01-01',
  'addDaysLocal must step forward cleanly across year boundary'
)

// 5. Month rollover: JS Date setMonth on Jan 31 + 1 month rolls past Feb 28 -> Mar 3
assert.strictEqual(
  addMonthsLocal('2026-01-31', 1),
  '2026-03-03',
  'addMonthsLocal must use local Date.setMonth semantics consistently'
)

// 6. Standard month addition
assert.strictEqual(
  addMonthsLocal('2026-06-15', 3),
  '2026-09-15',
  'addMonthsLocal must add months cleanly'
)

// 7. todayLocal format check (YYYY-MM-DD)
assert.match(todayLocal(), /^\d{4}-\d{2}-\d{2}$/, 'todayLocal must return YYYY-MM-DD')

console.log('✓ All Local Date Utility Tests Passed!')
