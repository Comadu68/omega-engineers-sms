const assert = require('assert')
const { localDateString, todayLocal, addDaysLocal, addMonthsLocal } = require('../src/main/utils/dates.cjs')

console.log('======================================================================')
console.log('--- STARTING LOCAL DATE UTILITY TESTS ---')
console.log('======================================================================')

// 1. localDateString formats local calendar components (no UTC shift)
const earlyLocal = new Date(2026, 11, 27, 0, 15, 0) // 2026-12-27 00:15 local
assert.strictEqual(localDateString(earlyLocal), '2026-12-27', 'localDateString must preserve local calendar day at 00:15')

const lateLocal = new Date(2026, 0, 1, 23, 59, 59)
assert.strictEqual(localDateString(lateLocal), '2026-01-01', 'localDateString must zero-pad month and day')

// 2. todayLocal matches YYYY-MM-DD and local date
const today = todayLocal()
assert.match(today, /^\d{4}-\d{2}-\d{2}$/, 'todayLocal must return YYYY-MM-DD format')
assert.strictEqual(today, localDateString(new Date()), 'todayLocal must match localDateString(new Date())')

// 3. addDaysLocal handles month and year boundaries without UTC drift
assert.strictEqual(addDaysLocal('2026-12-31', 1), '2027-01-01', 'addDaysLocal should roll over year boundary')
assert.strictEqual(addDaysLocal('2026-03-01', -1), '2026-02-28', 'addDaysLocal should step back to Feb 28 in non-leap year')
assert.strictEqual(addDaysLocal('2026-12-27', -6), '2026-12-21', 'addDaysLocal should compute 7-day trend start accurately')

// 4. addMonthsLocal handles year rollover
assert.strictEqual(addMonthsLocal('2026-08-15', 6), '2027-02-15', 'addMonthsLocal should advance 6 months across year boundary')

console.log('✓ All local date utility tests passed!')
