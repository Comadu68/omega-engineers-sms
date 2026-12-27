const fs = require('fs')
const path = require('path')
const os = require('os')
const assert = require('assert')

const dbHelper = require('../src/database/db.cjs')
const storageInspector = require('../src/main/services/storageInspector.cjs')
const backupService = require('../src/main/services/backupService.cjs')
const backupScheduler = require('../src/main/services/backupScheduler.cjs')
const settingsService = require('../src/main/services/settingsService.cjs')
const keyManager = require('../src/main/services/keyManager.cjs')
const authService = require('../src/main/services/authService.cjs')

async function runTests() {
  console.log('======================================================================')
  console.log('--- STARTING STORAGE TOPOLOGY, AUTO-BACKUP & ALERT TESTS ---')
  console.log('======================================================================')

  const rootTmp = fs.mkdtempSync(path.join(os.tmpdir(), 'omega_storage_test_'))

  try {
    // 1. Live Windows CIM smoke check on host system
    const hostVolumes = await storageInspector.getVolumes({ forceRefresh: true })
    if (process.platform === 'win32') {
      assert.ok(Array.isArray(hostVolumes) && hostVolumes.length >= 1, 'Windows host should report at least C: volume')
      assert.ok(hostVolumes.some((v) => v.driveLetter === 'C:'), 'Host volumes should contain C:')
    }
    console.log(`✓ Test 1: Live OS volume inspection returned ${hostVolumes.length} volume(s).`)

    // 2. Mocked Windows physical disk topologies (C:, same-SSD D:, 2nd HDD E:, External USB F:)
    storageInspector.setVolumeProviderForTest(async () => [
      {
        driveLetter: 'C:',
        volumeName: 'Windows',
        driveType: 3,
        diskIndex: 0,
        interfaceType: 'SCSI',
        mediaType: 'Fixed hard disk media',
        model: 'SAMSUNG NVMe 512GB',
        freeSpaceBytes: 80 * 1024 * 1024 * 1024
      },
      {
        driveLetter: 'D:',
        volumeName: 'Data Partition',
        driveType: 3,
        diskIndex: 0,
        interfaceType: 'SCSI',
        mediaType: 'Fixed hard disk media',
        model: 'SAMSUNG NVMe 512GB',
        freeSpaceBytes: 120 * 1024 * 1024 * 1024
      },
      {
        driveLetter: 'E:',
        volumeName: 'Archive HDD',
        driveType: 3,
        diskIndex: 1,
        interfaceType: 'SCSI',
        mediaType: 'Fixed hard disk media',
        model: 'WDC WD20EZBX 2TB',
        freeSpaceBytes: 500 * 1024 * 1024 * 1024
      },
      {
        driveLetter: 'F:',
        volumeName: 'OMEGA_USB',
        driveType: 2,
        diskIndex: 2,
        interfaceType: 'USB',
        mediaType: 'Removable Media',
        model: 'SanDisk Ultra USB 3.0',
        freeSpaceBytes: 28 * 1024 * 1024 * 1024
      }
    ])

    const liveDbOnC = 'C:\\Users\\Shop\\AppData\\Roaming\\omega\\data\\omega_service_station.db'

    const cCheck = await storageInspector.inspectBackupPath('C:\\Backups', liveDbOnC, { checkWritable: false })
    assert.strictEqual(cCheck.riskLevel, 'warn_same_drive_c')
    assert.strictEqual(cCheck.requiresAcknowledgement, true)

    const dSameDiskCheck = await storageInspector.inspectBackupPath('D:\\OmegaBackups', liveDbOnC, { checkWritable: false })
    assert.strictEqual(dSameDiskCheck.riskLevel, 'warn_same_physical_disk')
    assert.strictEqual(dSameDiskCheck.requiresAcknowledgement, true)
    assert.strictEqual(dSameDiskCheck.diskIndex, 0)
    assert.ok(dSameDiskCheck.warningMessage.includes('SAMSUNG NVMe 512GB'))

    const eSeparateDiskCheck = await storageInspector.inspectBackupPath('E:\\OmegaBackups', liveDbOnC, { checkWritable: false })
    assert.strictEqual(eSeparateDiskCheck.riskLevel, 'safe_separate_disk')
    assert.strictEqual(eSeparateDiskCheck.requiresAcknowledgement, false)

    const fExternalCheck = await storageInspector.inspectBackupPath('F:\\OmegaBackups', liveDbOnC, { checkWritable: false })
    assert.strictEqual(fExternalCheck.riskLevel, 'safe_external')
    assert.strictEqual(fExternalCheck.isExternal, true)

    const extDrives = await storageInspector.listExternalDrives()
    assert.strictEqual(extDrives.length, 1)
    assert.strictEqual(extDrives[0].driveLetter, 'F:')
    console.log('✓ Test 2: Physical disk C:, same-disk D:, separate-disk E:, and external USB F: detection passed.')

    // 3. Auto-backup configuration, alerts & non-admin redaction, 24h catch-up & retention pruning
    const dbDir = path.join(rootTmp, 'appdata')
    const autoDir = path.join(rootTmp, 'c_auto_backups')
    const usbDir = path.join(rootTmp, 'usb_backups')
    fs.mkdirSync(dbDir, { recursive: true })
    fs.mkdirSync(autoDir, { recursive: true })
    fs.mkdirSync(usbDir, { recursive: true })

    const testDbPath = path.join(dbDir, 'omega_service_station.db')
    dbHelper.setCustomDbPath(testDbPath)
    dbHelper.initDb(testDbPath)
    authService.setupAdmin({ username: 'admin', password: 'AdminPassword1!', displayName: 'Owner' })

    // Initial state: skipped setup -> critical alert for both Admin and non-Admin
    backupService.skipAutoBackupSetup()
    const adminInitialAlerts = await backupService.getBackupStatus({ isAdmin: true })
    assert.ok(adminInitialAlerts.alerts.some((a) => a.id === 'AUTO_BACKUP_NOT_CONFIGURED'))
    assert.ok(adminInitialAlerts.alerts.some((a) => a.id === 'RECOVERY_KEY_UNCONFIRMED'))

    const staffAlerts = await backupService.getBackupStatus({ isAdmin: false })
    assert.ok(staffAlerts.alerts.some((a) => a.id === 'AUTO_BACKUP_NOT_CONFIGURED'))
    assert.ok(!staffAlerts.alerts.some((a) => a.id === 'RECOVERY_KEY_UNCONFIRMED'), 'Recovery key alert must stay Admin-only')
    assert.strictEqual(staffAlerts.autoBackupDir, undefined, 'Non-admin status must not expose internal disk paths')

    // Acknowledge recovery key
    keyManager.acknowledgeRecoveryKey(dbDir)

    // Configure auto-backup on mocked C: disk path
    const liveDirDrive = storageInspector.extractDriveLetter(testDbPath)
    const targetDirDrive = storageInspector.extractDriveLetter(autoDir)
    storageInspector.setVolumeProviderForTest(async () => [
      {
        driveLetter: liveDirDrive,
        volumeName: 'System',
        driveType: 3,
        diskIndex: 0,
        interfaceType: 'SCSI',
        mediaType: 'Fixed',
        model: 'System SSD',
        freeSpaceBytes: 50 * 1024 * 1024 * 1024
      },
      ...(targetDirDrive && targetDirDrive !== liveDirDrive
        ? [
            {
              driveLetter: targetDirDrive,
              volumeName: 'SameDiskPart',
              driveType: 3,
              diskIndex: 0,
              interfaceType: 'SCSI',
              mediaType: 'Fixed',
              model: 'System SSD',
              freeSpaceBytes: 50 * 1024 * 1024 * 1024
            }
          ]
        : [])
    ])

    // Without acknowledgement -> throws SAME_DISK_ACK_REQUIRED
    let ackErr = false
    try {
      await backupService.setAutoBackupConfig({ dirPath: autoDir, sameDiskAcknowledged: false })
    } catch (e) {
      if (e.code === 'SAME_DISK_ACK_REQUIRED') ackErr = true
    }
    assert.strictEqual(ackErr, true, 'Same-disk backup folder must require explicit acknowledgement')

    // With acknowledgement -> creates initial snapshot and clears AUTO_BACKUP_NOT_CONFIGURED
    const cfgRes = await backupService.setAutoBackupConfig({
      dirPath: autoDir,
      sameDiskAcknowledged: true,
      retentionCount: 3,
      runImmediateBackup: true
    })
    assert.strictEqual(cfgRes.success, true)
    assert.ok(cfgRes.initialBackup.fileName.startsWith('omega_auto_'))

    const afterCfgAlerts = await backupService.getBackupStatus({ isAdmin: true })
    assert.strictEqual(afterCfgAlerts.alerts.length, 0, 'All critical alerts cleared right after setup + key ack')

    // Retention & 24h catch-up scheduler check: seed 3 older auto files + backdate last_auto_backup_at by 26h
    for (let i = 0; i < 3; i++) {
      const dummy = path.join(autoDir, `omega_auto_20250101_00000${i}_old.obak`)
      fs.writeFileSync(dummy, 'dummy')
      const pastDate = new Date(Date.now() - (100 + i) * 3600 * 1000)
      fs.utimesSync(dummy, pastDate, pastDate)
    }
    const twentySixHoursAgo = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString()
    settingsService.update('last_auto_backup_at', twentySixHoursAgo)

    const overdueAlerts = await backupService.getBackupStatus({ isAdmin: true })
    assert.ok(overdueAlerts.alerts.some((a) => a.id === 'AUTO_BACKUP_OVERDUE'))

    const tickRes = backupScheduler.executeTick()
    assert.strictEqual(tickRes.ran, true)
    assert.strictEqual(tickRes.success, true)
    const remainingAutoFiles = fs.readdirSync(autoDir).filter((f) => f.startsWith('omega_auto_'))
    assert.strictEqual(remainingAutoFiles.length, 3, 'Retention pruning must keep newest 3 auto backups')
    console.log('✓ Test 3: 24h catch-up scheduler, same-disk warning ack, retention pruning & alert redaction passed.')

    // 4. Weekly external drive enforcement + 7-day overdue alert
    await assert.rejects(
      () => backupService.createExternalBackup({ targetDir: autoDir }),
      /verified external \/ USB drive/i,
      'Internal SSD folder must be rejected for weekly external USB backup'
    )

    // Backdate system_installed_at by 8 days -> weekly overdue critical alert fires
    const eightDaysAgo = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000).toISOString()
    settingsService.update('system_installed_at', eightDaysAgo)
    const weeklyDueStatus = await backupService.getBackupStatus({ isAdmin: true })
    assert.strictEqual(weeklyDueStatus.weeklyOverdue, true)
    assert.ok(weeklyDueStatus.alerts.some((a) => a.id === 'WEEKLY_EXTERNAL_BACKUP_OVERDUE'))

    // Mock usbDir's drive as External USB and run external backup -> resets timer & clears alert
    const usbDrive = storageInspector.extractDriveLetter(usbDir)
    storageInspector.setVolumeProviderForTest(async () => [
      {
        driveLetter: usbDrive,
        volumeName: 'OMEGA_USB',
        driveType: 2,
        diskIndex: 5,
        interfaceType: 'USB',
        mediaType: 'Removable Media',
        model: 'Kingston DataTraveler',
        freeSpaceBytes: 30 * 1024 * 1024 * 1024
      }
    ])

    const extRes = await backupService.createExternalBackup({ targetDir: usbDir })
    assert.strictEqual(extRes.success, true)
    assert.ok(extRes.fileName.startsWith('omega_external_'))

    const afterExtStatus = await backupService.getBackupStatus({ isAdmin: true })
    assert.strictEqual(afterExtStatus.weeklyOverdue, false)
    assert.ok(!afterExtStatus.alerts.some((a) => a.id === 'WEEKLY_EXTERNAL_BACKUP_OVERDUE'))
    console.log('✓ Test 4: Weekly external USB verification & 7-day overdue alert lifecycle passed.')

    console.log('======================================================================')
    console.log('ALL STORAGE TOPOLOGY, AUTO-BACKUP & ALERT TESTS PASSED!')
    console.log('======================================================================')
  } finally {
    storageInspector.setVolumeProviderForTest(null)
    backupScheduler.stopScheduler()
    dbHelper.closeDb()
    fs.rmSync(rootTmp, { recursive: true, force: true })
  }
}

runTests().catch((err) => {
  console.error('STORAGE/BACKUP/ALERTS TEST FAILED:', err)
  process.exit(1)
})
