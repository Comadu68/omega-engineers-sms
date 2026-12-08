const fs = require('fs')
const path = require('path')
const { execFile } = require('child_process')

const VOLUME_CACHE_TTL_MS = 5000
let volumeCache = { fetchedAt: 0, volumes: null }
let customVolumeProvider = null

const setVolumeProviderForTest = (providerFn) => {
  customVolumeProvider = providerFn || null
  volumeCache = { fetchedAt: 0, volumes: null }
}

const clearVolumeCache = () => {
  volumeCache = { fetchedAt: 0, volumes: null }
}

const extractDriveLetter = (targetPath) => {
  if (!targetPath || typeof targetPath !== 'string') return ''
  const resolved = path.resolve(targetPath)
  if (resolved.startsWith('\\\\')) return ''
  const parsed = path.parse(resolved)
  const match = /^([A-Za-z]:)/.exec(parsed.root || '')
  return match ? match[1].toUpperCase() : ''
}

const findDeepestExistingDir = (targetPath) => {
  let current = path.resolve(String(targetPath))
  for (let i = 0; i < 64; i++) {
    if (fs.existsSync(current)) {
      try {
        if (fs.statSync(current).isDirectory()) return current
      } catch (_) {}
    }
    const parent = path.dirname(current)
    if (!parent || parent === current) break
    current = parent
  }
  return null
}

const checkFreeSpace = (targetPath) => {
  try {
    const existingDir = findDeepestExistingDir(targetPath)
    if (!existingDir || typeof fs.statfsSync !== 'function') return null
    const stats = fs.statfsSync(existingDir)
    return Number(stats.bavail) * Number(stats.bsize)
  } catch (_) {
    return null
  }
}

const isPathWritable = (targetPath) => {
  try {
    const existingDir = findDeepestExistingDir(targetPath)
    if (!existingDir) return false
    fs.accessSync(existingDir, fs.constants.W_OK | fs.constants.R_OK)
    const probeFile = path.join(existingDir, `.omega_probe_${process.pid}_${Date.now()}.tmp`)
    fs.writeFileSync(probeFile, 'ok')
    fs.unlinkSync(probeFile)
    return true
  } catch (_) {
    return false
  }
}

const normalizeVolumeRecord = (row) => {
  if (!row) return null
  const driveLetter = row.driveLetter ? String(row.driveLetter).toUpperCase() : ''
  const driveType = Number.isFinite(Number(row.driveType)) ? Number(row.driveType) : null
  const diskIndex = row.diskIndex !== null && row.diskIndex !== undefined && Number.isFinite(Number(row.diskIndex))
    ? Number(row.diskIndex)
    : null
  const interfaceType = row.interfaceType ? String(row.interfaceType).trim() : ''
  const mediaType = row.mediaType ? String(row.mediaType).trim() : ''
  const model = row.model ? String(row.model).trim() : ''
  const freeSpaceBytes = row.freeSpaceBytes !== null && row.freeSpaceBytes !== undefined && Number.isFinite(Number(row.freeSpaceBytes))
    ? Number(row.freeSpaceBytes)
    : null
  const sizeBytes = row.sizeBytes !== null && row.sizeBytes !== undefined && Number.isFinite(Number(row.sizeBytes))
    ? Number(row.sizeBytes)
    : null

  const isExternal =
    driveType === 2 ||
    interfaceType.toUpperCase() === 'USB' ||
    /external|removable/i.test(mediaType)

  return {
    driveLetter,
    volumeName: row.volumeName ? String(row.volumeName).trim() : '',
    driveType,
    diskIndex,
    interfaceType,
    mediaType,
    model,
    freeSpaceBytes,
    sizeBytes,
    isExternal,
    isNetwork: driveType === 4
  }
}

const fetchWindowsVolumesRaw = () => {
  if (process.platform !== 'win32') {
    return Promise.resolve([])
  }

  const psScript = [
    "$ErrorActionPreference = 'SilentlyContinue'",
    '$rows = @()',
    '$seen = @{}',
    'Get-CimInstance Win32_DiskDrive | ForEach-Object {',
    '  $disk = $_',
    '  Get-CimAssociatedInstance -InputObject $disk -ResultClassName Win32_DiskPartition | ForEach-Object {',
    '    $part = $_',
    '    Get-CimAssociatedInstance -InputObject $part -ResultClassName Win32_LogicalDisk | ForEach-Object {',
    '      $id = [string]$_.DeviceID',
    '      if (-not $seen.ContainsKey($id)) {',
    '        $seen[$id] = $true',
    '        $rows += [PSCustomObject]@{',
    '          driveLetter = $id',
    '          volumeName = [string]$_.VolumeName',
    '          driveType = [int]$_.DriveType',
    '          freeSpaceBytes = if ($_.FreeSpace -ne $null) { [double]$_.FreeSpace } else { $null }',
    '          sizeBytes = if ($_.Size -ne $null) { [double]$_.Size } else { $null }',
    '          diskIndex = [int]$disk.Index',
    '          interfaceType = [string]$disk.InterfaceType',
    '          mediaType = [string]$disk.MediaType',
    '          model = [string]$disk.Model',
    '        }',
    '      }',
    '    }',
    '  }',
    '}',
    'Get-CimInstance Win32_LogicalDisk | ForEach-Object {',
    '  $id = [string]$_.DeviceID',
    '  if (-not $seen.ContainsKey($id)) {',
    '    $rows += [PSCustomObject]@{',
    '      driveLetter = $id',
    '      volumeName = [string]$_.VolumeName',
    '      driveType = [int]$_.DriveType',
    '      freeSpaceBytes = if ($_.FreeSpace -ne $null) { [double]$_.FreeSpace } else { $null }',
    '      sizeBytes = if ($_.Size -ne $null) { [double]$_.Size } else { $null }',
    '      diskIndex = $null',
    '      interfaceType = ""',
    '      mediaType = ""',
    '      model = ""',
    '    }',
    '  }',
    '}',
    'ConvertTo-Json -InputObject @($rows) -Compress'
  ].join('\n')

  const encodedCommand = Buffer.from(psScript, 'utf16le').toString('base64')

  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-EncodedCommand', encodedCommand],
      { timeout: 6000, windowsHide: true },
      (err, stdout) => {
        if (err || !stdout || !stdout.trim()) {
          resolve([])
          return
        }
        try {
          const parsed = JSON.parse(stdout.trim())
          const arr = Array.isArray(parsed) ? parsed : [parsed]
          resolve(arr.map(normalizeVolumeRecord).filter(Boolean))
        } catch (_) {
          resolve([])
        }
      }
    )
  })
}

const getVolumes = async ({ forceRefresh = false } = {}) => {
  if (customVolumeProvider) {
    const provided = await customVolumeProvider()
    return (Array.isArray(provided) ? provided : []).map(normalizeVolumeRecord).filter(Boolean)
  }

  const now = Date.now()
  if (!forceRefresh && volumeCache.volumes && now - volumeCache.fetchedAt < VOLUME_CACHE_TTL_MS) {
    return volumeCache.volumes
  }

  const volumes = await fetchWindowsVolumesRaw()
  volumeCache = { fetchedAt: now, volumes }
  return volumes
}

const inspectBackupPath = async (targetPath, liveDbPath, options = {}) => {
  if (!targetPath || typeof targetPath !== 'string' || !targetPath.trim()) {
    throw new Error('Backup folder path is required.')
  }

  const normalizedPath = path.resolve(targetPath.trim())
  const normalizedLiveDb = liveDbPath && liveDbPath !== ':memory:' ? path.resolve(liveDbPath) : ''
  const driveLetter = extractDriveLetter(normalizedPath)
  const liveDbDriveLetter = normalizedLiveDb ? extractDriveLetter(normalizedLiveDb) : ''
  const isUncNetwork = normalizedPath.startsWith('\\\\')

  const volumes = await getVolumes({ forceRefresh: Boolean(options.forceRefresh) })
  const targetVol = volumes.find((v) => v.driveLetter === driveLetter) || null
  const liveVol = volumes.find((v) => v.driveLetter === liveDbDriveLetter) || null

  const diskIndex = targetVol ? targetVol.diskIndex : null
  const liveDbDiskIndex = liveVol ? liveVol.diskIndex : null
  const diskModel = targetVol ? targetVol.model : ''
  const isNetwork = isUncNetwork || Boolean(targetVol && targetVol.isNetwork)
  const isExternal = Boolean(!isNetwork && targetVol && targetVol.isExternal)

  const isSameDriveAsDb = Boolean(driveLetter && liveDbDriveLetter && driveLetter === liveDbDriveLetter)
  const isSamePhysicalDiskAsDb = Boolean(
    !isExternal &&
      !isNetwork &&
      diskIndex !== null &&
      liveDbDiskIndex !== null &&
      diskIndex === liveDbDiskIndex
  )

  const statFsFree = checkFreeSpace(normalizedPath)
  const freeSpaceBytes = statFsFree !== null ? statFsFree : targetVol ? targetVol.freeSpaceBytes : null
  const writable = options.checkWritable === false ? true : isPathWritable(normalizedPath)

  let riskLevel = 'safe_separate_disk'
  let warningTitle = ''
  let warningMessage = ''

  if (isNetwork) {
    riskLevel = 'warn_network_drive'
    warningTitle = 'Network Folder Selected'
    warningMessage =
      'This folder is on a network location. Scheduled backups may fail if the network share is disconnected or offline.'
  } else if (isSameDriveAsDb) {
    riskLevel = 'warn_same_drive_c'
    warningTitle = `Same Drive as Live Database (${driveLetter})`
    warningMessage =
      `This backup folder is on ${driveLetter}, the same drive where Omega Service Station stores its live database. ` +
      `If ${driveLetter} crashes or is wiped, both live data and backups will be lost. ` +
      `If this PC only has a single drive you can still proceed, and rely on weekly external USB backups.`
  } else if (isSamePhysicalDiskAsDb) {
    riskLevel = 'warn_same_physical_disk'
    const modelSuffix = diskModel ? ` (${diskModel})` : ''
    warningTitle = `Same Physical SSD/HDD as ${liveDbDriveLetter} (Disk #${diskIndex})`
    warningMessage =
      `${driveLetter} is another partition on the exact same physical drive${modelSuffix} as ${liveDbDriveLetter}. ` +
      `If that SSD/HDD fails physically, both ${liveDbDriveLetter} and ${driveLetter} will be lost together. ` +
      `You can still use ${driveLetter}, or pick a second physical / external drive for maximum safety.`
  } else if (isExternal) {
    riskLevel = 'safe_external'
  } else if (targetVol && diskIndex !== null && liveDbDiskIndex !== null && diskIndex !== liveDbDiskIndex) {
    riskLevel = 'safe_separate_disk'
  } else if (!driveLetter || !targetVol) {
    riskLevel = 'warn_unknown'
    warningTitle = 'Unverified Storage Device'
    warningMessage =
      'Could not verify the underlying physical disk for this path. Ensure it resides on a reliable drive separate from the live database if possible.'
  }

  const requiresAcknowledgement =
    riskLevel === 'warn_same_drive_c' || riskLevel === 'warn_same_physical_disk'

  return {
    normalizedPath,
    driveLetter,
    liveDbDriveLetter,
    diskIndex,
    liveDbDiskIndex,
    diskModel,
    volumeName: targetVol ? targetVol.volumeName : '',
    interfaceType: targetVol ? targetVol.interfaceType : '',
    isExternal,
    isNetwork,
    isSameDriveAsDb,
    isSamePhysicalDiskAsDb,
    freeSpaceBytes,
    writable,
    riskLevel,
    requiresAcknowledgement,
    warningTitle,
    warningMessage
  }
}

const listExternalDrives = async () => {
  const volumes = await getVolumes({ forceRefresh: true })
  return volumes
    .filter((v) => v.isExternal && v.driveLetter)
    .map((v) => {
      const rootPath = `${v.driveLetter}\\`
      const freeBytes = checkFreeSpace(rootPath) ?? v.freeSpaceBytes
      return {
        driveLetter: v.driveLetter,
        rootPath,
        defaultBackupDir: path.join(rootPath, 'Omega Engineers Backups'),
        volumeName: v.volumeName || 'External USB Drive',
        model: v.model || 'USB Storage',
        interfaceType: v.interfaceType || 'USB',
        driveType: v.driveType,
        freeSpaceBytes: freeBytes,
        sizeBytes: v.sizeBytes
      }
    })
}

module.exports = {
  extractDriveLetter,
  checkFreeSpace,
  isPathWritable,
  getVolumes,
  inspectBackupPath,
  listExternalDrives,
  clearVolumeCache,
  setVolumeProviderForTest
}
