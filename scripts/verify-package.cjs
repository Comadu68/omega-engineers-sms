const fs = require('fs')
const path = require('path')
const asar = require('@electron/asar')

const archive = path.join(__dirname, '..', 'release', 'win-unpacked', 'resources', 'app.asar')
if (!fs.existsSync(archive)) {
  console.error('Packaged archive not found:', archive)
  process.exit(1)
}

const entries = asar.listPackage(archive).map((entry) => entry.replace(/\\/g, '/'))
const required = [
  'src/shared/permissions.cjs',
  'src/main/main.cjs',
  'src/main/ipc/access.cjs',
  'src/main/ipc/security.ipc.cjs',
  'src/main/services/keyManager.cjs',
  'src/main/services/obakFormat.cjs',
  'src/main/services/storageInspector.cjs',
  'src/main/services/backupScheduler.cjs',
  'src/preload/preload.cjs',
  'dist/index.html'
]

const missing = required.filter((file) => !entries.includes('/' + file) && !entries.includes(file))
if (missing.length > 0) {
  console.error('Missing required files from app.asar:', missing)
  process.exit(1)
}

console.log('app.asar OK:', entries.length, 'entries verified (including src/shared/permissions.cjs)')
