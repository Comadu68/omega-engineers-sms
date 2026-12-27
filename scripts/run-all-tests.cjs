const { spawnSync } = require('child_process')
const path = require('path')

const TEST_SUITES = [
  'tests/integration.test.cjs',
  'tests/auth-admin-access.test.cjs',
  'tests/role-permissions.test.cjs',
  'tests/customer-validation.test.cjs',
  'tests/inventory-validation.test.cjs',
  'tests/appointments-fifo-billing.test.cjs',
  'tests/reports-validation.test.cjs',
  'tests/payments-integrity.test.cjs',
  'tests/ipc-authorization.test.cjs',
  'tests/db-encryption-recovery.test.cjs',
  'tests/storage-backup-alerts.test.cjs',
  'tests/audit-chain-stepup-lock.test.cjs',
  'tests/dates-local.test.cjs'
]

const rootDir = path.join(__dirname, '..')

for (const suite of TEST_SUITES) {
  console.log(`\n>>> Running ${suite}...`)
  const res = spawnSync(process.execPath, [path.join(rootDir, suite)], {
    cwd: rootDir,
    stdio: 'inherit'
  })
  if (res.status !== 0) {
    console.error(`\nFAILED: ${suite} exited with code ${res.status}`)
    process.exit(res.status || 1)
  }
}

console.log(`\nALL ${TEST_SUITES.length} TEST SUITES PASSED!`)
