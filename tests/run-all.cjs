const { spawnSync } = require('child_process')
const path = require('path')
const fs = require('fs')
const os = require('os')

const createdTempBackupDir = !process.env.OMEGA_BACKUP_DIR
const tempBackupDir =
  process.env.OMEGA_BACKUP_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'omega-test-backups-'))
process.env.OMEGA_BACKUP_DIR = tempBackupDir

const suites = fs.readdirSync(__dirname)
  .filter((f) => f.endsWith('.test.cjs'))
  .sort()

let failed = 0
for (const suite of suites) {
  console.log(`\n>>> Running ${suite} ...`)
  const res = spawnSync(process.execPath, [path.join(__dirname, suite)], {
    stdio: 'inherit',
    env: process.env
  })
  if (res.status !== 0) {
    failed++
    console.error(`FAILED: ${suite}`)
  }
}

if (createdTempBackupDir) {
  try {
    fs.rmSync(tempBackupDir, { recursive: true, force: true })
  } catch (_) {}
}

console.log(`\n${suites.length - failed}/${suites.length} suites passed`)
process.exit(failed ? 1 : 0)
