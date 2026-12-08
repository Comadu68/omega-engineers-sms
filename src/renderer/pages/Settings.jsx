import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Key,
  Save,
  Upload,
  FolderOpen,
  Lock,
  Plus,
  Pencil,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  HardDrive,
  RefreshCw,
  Usb,
  Copy,
  Check,
  Download
} from 'lucide-react'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { StepUpAuthModal } from '../components/StepUpAuthModal'

export const fetchSettingsScreenData = async (omegaApi = window.omega, currentUser = null) => {
  const isAdmin = currentUser?.role === 'admin_owner'
  const [allSettings, allBackups, logs] = await Promise.all([
    omegaApi.settings.getAll(),
    omegaApi.backup.list(),
    omegaApi.settings.getAuditLogs({ limit: 30 })
  ])

  let allUsers = []
  if (isAdmin) {
    try {
      allUsers = await omegaApi.auth.getUsers()
    } catch (err) {
      console.error('Failed to load staff accounts:', err)
      allUsers = []
    }
  }

  return {
    isAdmin,
    settings: allSettings,
    backups: allBackups,
    users: allUsers,
    auditLogs: logs
  }
}

export const Settings = ({
  currentUser,
  onDatabaseRestored,
  focusSection = null,
  onFocusHandled = null,
  onSecurityStateChanged = null
}) => {
  const isAdmin = currentUser?.role === 'admin_owner'

  const [settings, setSettings] = useState({
    station_name: 'Omega Engineers Service Station',
    company_name: 'Solotrade Company',
    station_address: '123 Galle Road, Colombo',
    station_phone: '011 234 5678',
    currency_symbol: 'Rs.',
    appointment_daily_capacity: '8',
    auto_backup_on_exit: 'false',
    idle_lock_minutes: '15'
  })

  const [backups, setBackups] = useState([])
  const [users, setUsers] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [backupStatus, setBackupStatus] = useState(null)
  const [externalDrives, setExternalDrives] = useState([])
  const [loadingDrives, setLoadingDrives] = useState(false)
  const [auditVerification, setAuditVerification] = useState(null)

  const [loading, setLoading] = useState(true)
  const [saveSuccess, setSaveSuccess] = useState(false)
  const [backupMessage, setBackupMessage] = useState('')
  const [backupError, setBackupError] = useState('')

  // Step-up authentication & restore flow state
  const [stepUpState, setStepUpState] = useState(null)
  const [restoreTarget, setRestoreTarget] = useState(null) // { filePath, requireRecoveryKey, legacyPlaintextWarning }
  const [pendingAutoDirInspect, setPendingAutoDirInspect] = useState(null) // { dirPath, inspection, retentionCount }
  const [sameDiskAckModal, setSameDiskAckModal] = useState(false)
  const [revealedKeyModal, setRevealedKeyModal] = useState({ open: false, key: '', copied: false, needsAck: false })

  // User Management Modals
  const [isAddUserOpen, setIsAddUserOpen] = useState(false)
  const [editingUser, setEditingUser] = useState(null)
  const [userForm, setUserForm] = useState({
    username: '',
    displayName: '',
    role: 'receptionist_service_advisor',
    password: ''
  })
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: ''
  })
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false)
  const [selectedUserForPassword, setSelectedUserForPassword] = useState(null)

  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const refreshExternalDrives = async () => {
    if (!isAdmin || !window.omega?.backup?.listExternalDrives) return
    try {
      setLoadingDrives(true)
      const drives = await window.omega.backup.listExternalDrives()
      setExternalDrives(Array.isArray(drives) ? drives : [])
    } catch (_) {
      setExternalDrives([])
    } finally {
      setLoadingDrives(false)
    }
  }

  const loadSettingsData = async () => {
    try {
      setLoading(true)
      const data = await fetchSettingsScreenData(window.omega, currentUser)
      setSettings(data.settings)
      setBackups(data.backups)
      setUsers(data.users)
      setAuditLogs(data.auditLogs)

      if (data.isAdmin && window.omega?.backup?.getStatus) {
        try {
          const st = await window.omega.backup.getStatus()
          setBackupStatus(st)
          if (st?.auditChain) {
            setAuditVerification(st.auditChain)
          }
        } catch (_) {}
        refreshExternalDrives()
      }
    } catch (err) {
      console.error('Failed to load settings:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSettingsData()
  }, [currentUser?.id, currentUser?.role])

  useEffect(() => {
    if (!focusSection || loading) return
    const sectionMap = {
      'security-encryption': 'settings-security-encryption',
      'auto-backup': 'settings-auto-backup',
      'external-backup': 'settings-external-backup',
      'audit-log': 'settings-audit-log'
    }
    const domId = sectionMap[focusSection]
    if (domId) {
      const el = document.getElementById(domId)
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    }
    if (onFocusHandled) onFocusHandled()
  }, [focusSection, loading])

  const handleSaveSettings = async (e) => {
    e.preventDefault()
    setSaveSuccess(false)
    try {
      await window.omega.settings.updateMultiple(settings)
      setSaveSuccess(true)
      if (onSecurityStateChanged) onSecurityStateChanged()
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      alert(err.message || 'Failed to save settings.')
    }
  }

  const handleCreateBackup = async () => {
    setBackupMessage('')
    setBackupError('')
    try {
      const res = await window.omega.backup.create()
      setBackupMessage(`Encrypted backup created: ${res.fileName}`)
      await loadSettingsData()
      if (onSecurityStateChanged) onSecurityStateChanged()
    } catch (err) {
      setBackupError(err.message || 'Failed to create database backup.')
    }
  }

  const handleCreateExternalBackup = async (targetDir) => {
    setBackupMessage('')
    setBackupError('')
    try {
      let chosenDir = targetDir
      if (!chosenDir) {
        chosenDir = await window.omega.backup.selectFolder()
      }
      if (!chosenDir) return

      const res = await window.omega.backup.createExternal(chosenDir)
      setBackupMessage(`Weekly USB backup created: ${res.backupPath}`)
      await loadSettingsData()
      if (onSecurityStateChanged) onSecurityStateChanged()
    } catch (err) {
      setBackupError(err.message || 'External USB backup failed.')
    }
  }

  const handleChooseAutoBackupFolder = async () => {
    setBackupError('')
    setBackupMessage('')
    try {
      const selected = await window.omega.backup.selectFolder()
      if (!selected) return
      const inspection = await window.omega.backup.inspectPath(selected)
      setSameDiskAckModal(false)
      setPendingAutoDirInspect({
        dirPath: selected,
        inspection,
        retentionCount: Number(backupStatus?.retentionCount || settings.auto_backup_retention || 30)
      })
    } catch (err) {
      setBackupError(err.message || 'Failed to inspect selected folder.')
    }
  }

  const handleConfirmAutoFolderWithStepUp = () => {
    if (!pendingAutoDirInspect) return
    if (pendingAutoDirInspect.inspection?.requiresAcknowledgement && !sameDiskAckModal) {
      setBackupError('Please check the risk acknowledgement box to proceed with this drive.')
      return
    }
    const captured = pendingAutoDirInspect
    const acked = sameDiskAckModal
    setPendingAutoDirInspect(null)
    setStepUpState({
      title: 'Confirm Auto-Backup Folder Change',
      description: `Enter your Administrator password to set 24-hour auto-backups to "${captured.dirPath}".`,
      confirmLabel: 'Save & Run Backup',
      onConfirm: async ({ adminPassword }) => {
        await window.omega.backup.setAutoConfig({
          dirPath: captured.dirPath,
          sameDiskAcknowledged: acked,
          retentionCount: captured.retentionCount,
          runImmediateBackup: true,
          adminPassword
        })
        setBackupMessage(`Auto-backup configured at "${captured.dirPath}" and initial snapshot created.`)
        setStepUpState(null)
        await loadSettingsData()
        if (onSecurityStateChanged) onSecurityStateChanged()
      }
    })
  }

  const handleRunAutoBackupNow = async () => {
    if (!backupStatus?.autoBackupDir) {
      handleChooseAutoBackupFolder()
      return
    }
    setStepUpState({
      title: 'Confirm Auto-Backup Snapshot',
      description: `Enter Administrator password to trigger an immediate snapshot to "${backupStatus.autoBackupDir}".`,
      confirmLabel: 'Run Auto Backup Now',
      onConfirm: async ({ adminPassword }) => {
        await window.omega.backup.setAutoConfig({
          dirPath: backupStatus.autoBackupDir,
          sameDiskAcknowledged: true,
          retentionCount: backupStatus.retentionCount || 30,
          runImmediateBackup: true,
          adminPassword
        })
        setBackupMessage('24-hour automatic backup snapshot created.')
        setStepUpState(null)
        await loadSettingsData()
        if (onSecurityStateChanged) onSecurityStateChanged()
      }
    })
  }

  const handleOpenBackupFolder = async () => {
    try {
      await window.omega.backup.openFolder()
    } catch (err) {
      alert(err.message || 'Failed to open backup folder.')
    }
  }

  const startRestoreFlow = async (filePath = null) => {
    setBackupError('')
    try {
      let targetPath = filePath
      if (!targetPath) {
        targetPath = await window.omega.backup.selectFile()
      }
      if (!targetPath) return

      setRestoreTarget({
        filePath: targetPath,
        requireRecoveryKey: false,
        legacyPlaintextWarning: false
      })
    } catch (err) {
      setBackupError(err.message || 'Failed to select backup file.')
    }
  }

  const handleExecuteRestore = async ({ adminPassword, recoveryKey, allowLegacyPlaintext }) => {
    if (!restoreTarget?.filePath) return
    try {
      const res = await window.omega.backup.restore({
        filePath: restoreTarget.filePath,
        adminPassword,
        recoveryKey: recoveryKey || null,
        allowLegacyPlaintext: Boolean(allowLegacyPlaintext)
      })
      setRestoreTarget(null)
      if (res.success && res.integrityOk) {
        alert('Database successfully restored and integrity verified! Application data will now refresh.')
        if (onDatabaseRestored) {
          onDatabaseRestored()
        } else {
          window.location.reload()
        }
      } else {
        alert('Database restored with warnings. Please inspect data integrity.')
      }
    } catch (err) {
      const msg = String(err?.message || '')
      if (msg.includes('another PC or installation') || msg.includes('Recovery Key')) {
        setRestoreTarget((prev) => (prev ? { ...prev, requireRecoveryKey: true } : prev))
      } else if (msg.includes('unencrypted legacy .db backup')) {
        setRestoreTarget((prev) => (prev ? { ...prev, legacyPlaintextWarning: true } : prev))
      }
      throw err
    }
  }

  const handleViewRecoveryKey = async () => {
    setBackupError('')
    if (backupStatus?.keyStatus && !backupStatus.keyStatus.recoveryKeyAcknowledged) {
      try {
        const res = await window.omega.security.getInitialRecoveryKey()
        setRevealedKeyModal({ open: true, key: res.recoveryKey, copied: false, needsAck: true })
        return
      } catch (_) {}
    }

    setStepUpState({
      title: 'Reveal Database Recovery Key',
      description: 'Enter your Administrator password to view or print your offline Recovery Key.',
      confirmLabel: 'Reveal Recovery Key',
      onConfirm: async ({ adminPassword }) => {
        const res = await window.omega.security.revealRecoveryKey(adminPassword)
        setStepUpState(null)
        setRevealedKeyModal({
          open: true,
          key: res.recoveryKey,
          copied: false,
          needsAck: !backupStatus?.keyStatus?.recoveryKeyAcknowledged
        })
      }
    })
  }

  const handleAcknowledgeRecoveryKey = async () => {
    try {
      await window.omega.security.acknowledgeRecoveryKey()
      setRevealedKeyModal({ open: false, key: '', copied: false, needsAck: false })
      setBackupMessage('Recovery Key confirmed as stored safely.')
      await loadSettingsData()
      if (onSecurityStateChanged) onSecurityStateChanged()
    } catch (err) {
      setBackupError(err.message || 'Failed to confirm Recovery Key.')
    }
  }

  const handleDownloadRecoverySheet = () => {
    if (!revealedKeyModal.key) return
    const content = [
      'OMEGA ENGINEERS SERVICE STATION — DATABASE RECOVERY KEY',
      '========================================================',
      '',
      `Recovery Key: ${revealedKeyModal.key}`,
      `Exported At:  ${new Date().toISOString()}`,
      '',
      'Keep this Recovery Key in a safe offline location. It is required to decrypt',
      '.obak backups on a replacement PC or fresh Windows installation.'
    ].join('\r\n')
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'Omega-Service-Station-Recovery-Key.txt'
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  const handleVerifyAuditIntegrity = async () => {
    try {
      const report = await window.omega.security.verifyAuditLog()
      setAuditVerification(report)
      await loadSettingsData()
      if (onSecurityStateChanged) onSecurityStateChanged()
    } catch (err) {
      setBackupError(err.message || 'Failed to verify audit log.')
    }
  }

  const handleCreateUser = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!isAdmin) {
      setFormError('Access denied: Administrator privileges are required.')
      return
    }
    if (!userForm.username.trim() || !userForm.displayName.trim() || !userForm.password) {
      setFormError('All fields are required.')
      return
    }
    if (userForm.password.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.auth.createUser({
        username: userForm.username.trim(),
        displayName: userForm.displayName.trim(),
        role: userForm.role,
        password: userForm.password
      })
      setIsAddUserOpen(false)
      setUserForm({ username: '', displayName: '', role: 'receptionist_service_advisor', password: '' })
      const allUsers = await window.omega.auth.getUsers()
      setUsers(allUsers)
    } catch (err) {
      setFormError(err.message || 'Failed to create user.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateUser = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!isAdmin) {
      setFormError('Access denied: Administrator privileges are required.')
      return
    }
    try {
      setIsSubmitting(true)
      await window.omega.auth.updateUser(editingUser.id, {
        displayName: userForm.displayName.trim(),
        role: userForm.role,
        isActive: userForm.isActive
      })
      setEditingUser(null)
      const allUsers = await window.omega.auth.getUsers()
      setUsers(allUsers)
    } catch (err) {
      setFormError(err.message || 'Failed to update user.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChangePassword = async (e) => {
    e.preventDefault()
    setFormError('')
    const isSelfChange = selectedUserForPassword?.id === currentUser?.id
    if (isSelfChange && !passwordForm.currentPassword) {
      setFormError('Current password is required to change your password.')
      return
    }
    if (!passwordForm.newPassword || passwordForm.newPassword.length < 8) {
      setFormError('Password must be at least 8 characters.')
      return
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFormError('Passwords do not match.')
      return
    }

    if (currentUser?.role !== 'admin_owner' && selectedUserForPassword?.id !== currentUser?.id) {
      setFormError('You are only authorized to change your own password.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.auth.changePassword(
        selectedUserForPassword.id,
        passwordForm.newPassword,
        isSelfChange ? passwordForm.currentPassword : undefined
      )
      setIsPasswordModalOpen(false)
      setSelectedUserForPassword(null)
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
      alert('Password updated successfully!')
    } catch (err) {
      setFormError(err.message || 'Failed to change password.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 B'
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(1))} ${sizes[i]}`
  }

  return (
    <div className="content-scrollable">
      <div className="toolbar">
        <div>
          <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 800 }}>
            {isAdmin ? 'System Settings & Maintenance' : 'Account Settings'}
          </h2>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            {isAdmin
              ? 'Service station configuration, encrypted database security, automated backups, and audit log verification.'
              : 'View your account details and update your login password.'}
          </div>
        </div>
      </div>

      {!isAdmin ? (
        <div style={{ maxWidth: '560px' }}>
          <div className="card">
            <div className="card-header">
              <h3 className="card-title">My Account &amp; Password</h3>
            </div>

            <div style={{ marginBottom: '16px', padding: '14px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '15px', fontWeight: 700, color: 'var(--text-main)' }}>{currentUser?.displayName || 'User'}</div>
              <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '2px' }}>Username: <strong>{currentUser?.username}</strong></div>
              <div style={{ fontSize: '12px', color: 'var(--primary)', fontWeight: 600, marginTop: '6px', textTransform: 'capitalize' }}>
                Role: {currentUser?.role ? currentUser.role.replace(/_/g, ' ') : ''}
              </div>
            </div>

            <button
              type="button"
              className="btn btn-primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              onClick={() => {
                setFormError('')
                setSelectedUserForPassword(currentUser)
                setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
                setIsPasswordModalOpen(true)
              }}
            >
              <Key size={14} />
              <span>Change My Password</span>
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1.25fr 1fr', gap: '20px' }}>
          {/* Left Column: Workshop Settings, Encryption & Backup Platform */}
          <div>
            {/* General Station Settings */}
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">General Service Station Information</h3>
              </div>

              {saveSuccess && (
                <div style={{ background: 'var(--success-bg)', color: 'var(--success-text)', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={14} color="var(--success-text)" />
                  <span>Settings saved successfully.</span>
                </div>
              )}

              <form onSubmit={handleSaveSettings}>
                <div className="form-group">
                  <label className="form-label">Service Station Name</label>
                  <input
                    type="text"
                    className="form-input"
                    value={settings.station_name || ''}
                    onChange={(e) => setSettings({ ...settings, station_name: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Company / Entity Name</label>
                    <input
                      type="text"
                      className="form-input"
                      value={settings.company_name || ''}
                      onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Station Contact Phone</label>
                    <input
                      type="text"
                      className="form-input"
                      value={settings.station_phone || ''}
                      onChange={(e) => setSettings({ ...settings, station_phone: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Station Address</label>
                  <input
                    type="text"
                    className="form-input"
                    value={settings.station_address || ''}
                    onChange={(e) => setSettings({ ...settings, station_address: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Daily Appointment Capacity</label>
                    <input
                      type="number"
                      className="form-input"
                      value={settings.appointment_daily_capacity || '8'}
                      onChange={(e) => setSettings({ ...settings, appointment_daily_capacity: e.target.value })}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label">Currency Symbol</label>
                    <input
                      type="text"
                      className="form-input"
                      value={settings.currency_symbol || 'Rs.'}
                      onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Idle Terminal Auto-Lock</label>
                    <select
                      className="form-select"
                      value={settings.idle_lock_minutes ?? '15'}
                      onChange={(e) => setSettings({ ...settings, idle_lock_minutes: e.target.value })}
                    >
                      <option value="5">After 5 minutes</option>
                      <option value="10">After 10 minutes</option>
                      <option value="15">After 15 minutes (Recommended)</option>
                      <option value="30">After 30 minutes</option>
                      <option value="60">After 60 minutes</option>
                      <option value="0">Disabled</option>
                    </select>
                  </div>
                  <div className="form-group" style={{ display: 'flex', alignItems: 'flex-end', paddingBottom: '8px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={settings.auto_backup_on_exit === 'true' || settings.auto_backup_on_exit === true}
                        onChange={(e) => setSettings({ ...settings, auto_backup_on_exit: String(e.target.checked) })}
                        style={{ width: '15px', height: '15px' }}
                      />
                      <span>Auto-backup on application close</span>
                    </label>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary">
                  Save Station Settings
                </button>
              </form>
            </div>

            {/* Database Encryption & Recovery Key */}
            <div className="card" id="settings-security-encryption">
              <div className="card-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <ShieldCheck size={18} color="var(--success-text)" />
                  <h3 className="card-title">Database At-Rest Encryption &amp; Recovery Key</h3>
                </div>
                <Badge status="available" text="ChaCha20-Poly1305 Active" />
              </div>

              <p style={{ margin: '0 0 12px 0', fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                Your local SQLite database and <code>.obak</code> snapshots are encrypted on disk using a hardware-bound Windows DPAPI keystore and verified via SHA-256 checksums.
              </p>

              {backupStatus?.keyStatus?.initialized && !backupStatus.keyStatus.recoveryKeyAcknowledged ? (
                <div style={{ background: '#FEF2F2', border: '1px solid #FCA5A5', color: '#991B1B', padding: '10px 12px', borderRadius: '8px', fontSize: '12px', marginBottom: '12px' }}>
                  <div style={{ fontWeight: 700, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <ShieldAlert size={14} color="#DC2626" />
                    <span>Action Required: Confirm Your Recovery Key</span>
                  </div>
                  <div style={{ marginBottom: '8px' }}>
                    Save or print your offline Recovery Key so backups can be unlocked on a replacement PC.
                  </div>
                  <button type="button" className="btn btn-danger btn-sm" onClick={handleViewRecoveryKey}>
                    View &amp; Confirm Recovery Key
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px' }}>
                  <div style={{ fontSize: '12px', color: 'var(--success-text)', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                    <CheckCircle2 size={14} />
                    <span>Recovery Key confirmed safely stored offline</span>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={handleViewRecoveryKey}
                  >
                    <Key size={13} />
                    <span>View / Print Recovery Key</span>
                  </button>
                </div>
              )}
            </div>

            {/* 24-Hour Auto-Backup & Weekly External USB Backup & Restore */}
            <div className="card" id="settings-auto-backup">
              <div className="card-header">
                <div>
                  <h3 className="card-title">Automated 24h Backups, External USB &amp; Disaster Recovery</h3>
                  <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    Integrity-verified encrypted <code>.obak</code> snapshots
                  </div>
                </div>
              </div>

              {backupMessage && (
                <div style={{ background: 'var(--success-bg)', color: 'var(--success-text)', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <CheckCircle2 size={14} color="var(--success-text)" />
                  <span>{backupMessage}</span>
                </div>
              )}

              {backupError && (
                <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '8px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
                  {backupError}
                </div>
              )}

              {/* 24h Auto-Backup Box */}
              <div style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <HardDrive size={15} color="var(--primary)" />
                    <span>24-Hour Automatic Backup Location</span>
                  </div>
                  {backupStatus?.autoConfigured ? (
                    <Badge status="available" text={`Configured (Keep ${backupStatus.retentionCount})`} />
                  ) : (
                    <Badge status="cancelled" text="Not Configured" />
                  )}
                </div>

                <div style={{ fontSize: '12px', fontFamily: 'monospace', background: '#FFFFFF', border: '1px solid var(--border-color)', padding: '7px 10px', borderRadius: '6px', marginBottom: '8px', wordBreak: 'break-all' }}>
                  {backupStatus?.autoBackupDir || 'No auto-backup folder selected'}
                </div>

                {backupStatus?.autoDirInspection?.requiresAcknowledgement && (
                  <div style={{ background: '#FEF3C7', border: '1px solid #F59E0B', color: '#92400E', padding: '8px 10px', borderRadius: '6px', fontSize: '11px', marginBottom: '8px', display: 'flex', gap: '6px', alignItems: 'flex-start' }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0, marginTop: '1px' }} />
                    <div>
                      <strong>Single-Disk Notice:</strong> {backupStatus.autoDirInspection.warningMessage}
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    Last auto-backup:{' '}
                    <strong>
                      {backupStatus?.lastAutoAt
                        ? backupStatus.lastAutoAt.slice(0, 19).replace('T', ' ')
                        : 'Never'}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleChooseAutoBackupFolder}>
                      Change Folder...
                    </button>
                    <button type="button" className="btn btn-primary btn-sm" onClick={handleRunAutoBackupNow}>
                      Run Auto Backup Now
                    </button>
                  </div>
                </div>
              </div>

              {/* Weekly External USB Drive Backup Box */}
              <div id="settings-external-backup" style={{ background: 'var(--bg-main)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <div style={{ fontWeight: 700, fontSize: '13px', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                    <Usb size={15} color="var(--primary)" />
                    <span>Weekly External USB Drive Backup</span>
                  </div>
                  {backupStatus?.weeklyOverdue ? (
                    <Badge status="cancelled" text={`Overdue (${backupStatus.daysSinceExternal}d)`} />
                  ) : (
                    <Badge
                      status="available"
                      text={`OK (${backupStatus?.daysUntilExternalDue ?? 7}d remaining)`}
                    />
                  )}
                </div>

                <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginBottom: '8px' }}>
                  Last external USB backup:{' '}
                  <strong>
                    {backupStatus?.lastExternalAt
                      ? `${backupStatus.lastExternalAt.slice(0, 16).replace('T', ' ')}${backupStatus.lastExternalDrive ? ` (${backupStatus.lastExternalDrive})` : ''}`
                      : 'Never recorded — connect a USB drive below'}
                  </strong>
                </div>

                <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap', marginBottom: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={refreshExternalDrives}
                    disabled={loadingDrives}
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  >
                    <RefreshCw size={12} />
                    <span>{loadingDrives ? 'Scanning...' : 'Refresh USB Drives'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handleCreateExternalBackup(null)}
                  >
                    Choose External Folder...
                  </button>
                </div>

                {externalDrives.length === 0 ? (
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                    No removable USB drive detected. Plug in a USB drive and click &quot;Refresh USB Drives&quot;.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {externalDrives.map((d) => (
                      <div
                        key={d.driveLetter}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          background: '#FFFFFF',
                          border: '1px solid var(--border-color)',
                          borderRadius: '6px',
                          padding: '6px 10px',
                          fontSize: '12px'
                        }}
                      >
                        <div>
                          <strong>{d.driveLetter}</strong> — {d.volumeName}{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                            ({d.model}, {d.freeSpaceBytes ? `${formatFileSize(d.freeSpaceBytes)} free` : 'ready'})
                          </span>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => handleCreateExternalBackup(d.defaultBackupDir)}
                        >
                          Back Up to {d.driveLetter}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Manual Snapshot & Restore Buttons */}
              <div style={{ display: 'flex', gap: '10px', marginBottom: '14px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={handleCreateBackup}>
                  <Save size={14} />
                  <span>Create Manual Backup Now</span>
                </button>
                <button type="button" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={() => startRestoreFlow()}>
                  <Upload size={14} />
                  <span>Restore from File...</span>
                </button>
                <button type="button" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }} onClick={handleOpenBackupFolder}>
                  <FolderOpen size={14} />
                  <span>Open Backups Folder</span>
                </button>
              </div>

              <div style={{ fontSize: '13px', fontWeight: 700, marginBottom: '8px' }}>
                Available Snapshot Backups ({backups.length})
              </div>

              {backups.length === 0 ? (
                <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '12px', padding: '12px', background: 'var(--bg-main)', borderRadius: '6px' }}>
                  No backups created yet. Click &quot;Create Manual Backup Now&quot; to safeguard your data.
                </p>
              ) : (
                <div style={{ maxHeight: '220px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Backup File</th>
                        <th>Type</th>
                        <th>Size</th>
                        <th>Created</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {backups.map((b, idx) => (
                        <tr key={idx}>
                          <td style={{ fontWeight: 600, fontSize: '11px' }}>
                            <div>{b.fileName}</div>
                            <div style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                              {b.format === 'obak' ? 'Encrypted .obak' : 'Legacy .db'}
                            </div>
                          </td>
                          <td style={{ fontSize: '11px', textTransform: 'capitalize' }}>{b.backupType || 'manual'}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{formatFileSize(b.sizeBytes)}</td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '11px' }}>{b.createdAt ? b.createdAt.slice(0, 16).replace('T', ' ') : ''}</td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              style={{ fontSize: '11px', padding: '2px 6px' }}
                              onClick={() => startRestoreFlow(b.filePath)}
                            >
                              Restore
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: User Management & Tamper-Evident Security Audit Log */}
          <div>
            <div className="card">
              <div className="card-header">
                <h3 className="card-title">Staff User Management</h3>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  onClick={() => {
                    setFormError('')
                    setUserForm({ username: '', displayName: '', role: 'receptionist_service_advisor', password: '' })
                    setIsAddUserOpen(true)
                  }}
                >
                  <Plus size={13} />
                  <span>Add User</span>
                </button>
              </div>

              <table className="data-table">
                <thead>
                  <tr>
                    <th>Display Name</th>
                    <th>Username</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{u.displayName}</div>
                      </td>
                      <td style={{ color: 'var(--text-muted)' }}>{u.username}</td>
                      <td>
                        <span style={{ fontSize: '11px', textTransform: 'capitalize', fontWeight: 600, color: 'var(--primary)' }}>
                          {u.role ? u.role.replace(/_/g, ' ') : ''}
                        </span>
                      </td>
                      <td>
                        <Badge
                          status={u.isActive ? 'available' : 'off_duty'}
                          text={u.isActive ? 'Active' : 'Inactive'}
                        />
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 6px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                            title="Change User Password"
                            onClick={() => {
                              setFormError('')
                              setSelectedUserForPassword(u)
                              setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
                              setIsPasswordModalOpen(true)
                            }}
                          >
                            <Key size={12} />
                            <span>Password</span>
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ padding: '2px 6px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                            title="Edit User"
                            onClick={() => {
                              setFormError('')
                              setEditingUser(u)
                              setUserForm({
                                displayName: u.displayName,
                                role: u.role,
                                isActive: u.isActive
                              })
                            }}
                          >
                            <Pencil size={12} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Tamper-Evident Audit Trail Log */}
            <div className="card" id="settings-audit-log">
              <div className="card-header" style={{ flexWrap: 'wrap', gap: '8px' }}>
                <h3 className="card-title">Security &amp; Action Audit Log</h3>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  onClick={handleVerifyAuditIntegrity}
                >
                  <ShieldCheck size={13} />
                  <span>Verify Chain Integrity</span>
                </button>
              </div>

              {auditVerification && (
                <div
                  style={{
                    marginBottom: '10px',
                    padding: '8px 10px',
                    borderRadius: '6px',
                    fontSize: '11px',
                    background: auditVerification.valid ? '#ECFDF5' : '#FEF2F2',
                    border: `1px solid ${auditVerification.valid ? '#A7F3D0' : '#FECACA'}`,
                    color: auditVerification.valid ? '#065F46' : '#991B1B',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {auditVerification.valid ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
                  <span>
                    {auditVerification.valid
                      ? `SHA-256 Chain Verified (${auditVerification.chainedRows} chained records, ${auditVerification.legacyUnchainedCount || 0} legacy)`
                      : auditVerification.reason}
                  </span>
                </div>
              )}

              <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {auditLogs.length === 0 ? (
                  <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '12px' }}>
                    No recent audit log actions.
                  </p>
                ) : (
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>User</th>
                        <th>Action</th>
                        <th>Target</th>
                      </tr>
                    </thead>
                    <tbody>
                      {auditLogs.map((log) => (
                        <tr key={log.id}>
                          <td style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                            {log.createdAt ? log.createdAt.slice(0, 16).replace('T', ' ') : ''}
                          </td>
                          <td style={{ fontWeight: 600, fontSize: '11px' }}>{log.displayName || log.username || 'System'}</td>
                          <td>
                            <span style={{ fontSize: '11px', fontWeight: 600, color: 'var(--primary)' }}>
                              {log.action}
                            </span>
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: '11px' }}>
                            {log.entityType} #{log.entityId}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Disk Inspection Confirmation Modal (Auto-Backup Folder Picker) */}
      {isAdmin && pendingAutoDirInspect && (
        <Modal
          isOpen={true}
          title="Inspect Selected Auto-Backup Folder"
          onClose={() => setPendingAutoDirInspect(null)}
          footer={
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setPendingAutoDirInspect(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={handleConfirmAutoFolderWithStepUp}>
                Continue
              </button>
            </>
          }
        >
          <div style={{ fontSize: '12px', fontFamily: 'monospace', background: 'var(--bg-main)', padding: '8px 10px', borderRadius: '6px', marginBottom: '12px' }}>
            {pendingAutoDirInspect.dirPath}
          </div>

          <div
            style={{
              padding: '10px 12px',
              borderRadius: '8px',
              fontSize: '12px',
              background: pendingAutoDirInspect.inspection?.requiresAcknowledgement ? '#FEF3C7' : '#ECFDF5',
              border: `1px solid ${pendingAutoDirInspect.inspection?.requiresAcknowledgement ? '#F59E0B' : '#10B981'}`,
              color: pendingAutoDirInspect.inspection?.requiresAcknowledgement ? '#92400E' : '#065F46'
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              {pendingAutoDirInspect.inspection?.requiresAcknowledgement ? <AlertTriangle size={14} /> : <CheckCircle2 size={14} />}
              <span>{pendingAutoDirInspect.inspection?.warningTitle || 'Separate Drive Verified'}</span>
            </div>
            {pendingAutoDirInspect.inspection?.warningMessage && (
              <p style={{ margin: '0 0 8px 0' }}>{pendingAutoDirInspect.inspection.warningMessage}</p>
            )}
            {pendingAutoDirInspect.inspection?.requiresAcknowledgement && (
              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={sameDiskAckModal}
                  onChange={(e) => setSameDiskAckModal(e.target.checked)}
                  style={{ marginTop: '2px' }}
                />
                <span>I understand both drives share the same hardware/drive and want to use this location anyway.</span>
              </label>
            )}
          </div>
        </Modal>
      )}

      {/* Step-Up Admin Auth Modal for Restore or High-Risk Actions */}
      <StepUpAuthModal
        isOpen={Boolean(restoreTarget)}
        title="Confirm Database Restore"
        description={`A safety backup will be created before restoring "${restoreTarget?.filePath || ''}". Enter your Administrator password to proceed.`}
        confirmLabel="Verify & Restore Database"
        requireRecoveryKey={Boolean(restoreTarget?.requireRecoveryKey)}
        legacyPlaintextWarning={Boolean(restoreTarget?.legacyPlaintextWarning)}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleExecuteRestore}
      />

      <StepUpAuthModal
        isOpen={Boolean(stepUpState)}
        title={stepUpState?.title}
        description={stepUpState?.description}
        confirmLabel={stepUpState?.confirmLabel}
        onCancel={() => setStepUpState(null)}
        onConfirm={stepUpState?.onConfirm}
      />

      {/* Revealed Recovery Key Modal */}
      {revealedKeyModal.open && (
        <Modal
          isOpen={true}
          title="Database Recovery Key"
          onClose={() => setRevealedKeyModal({ open: false, key: '', copied: false, needsAck: false })}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setRevealedKeyModal({ open: false, key: '', copied: false, needsAck: false })}
              >
                Close
              </button>
              {revealedKeyModal.needsAck && (
                <button type="button" className="btn btn-primary" onClick={handleAcknowledgeRecoveryKey}>
                  Confirm I Saved This Key
                </button>
              )}
            </>
          }
        >
          <p style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: 0 }}>
            Store this Recovery Key outside this computer. It is required to restore an encrypted <code>.obak</code> backup onto a new PC or after reinstalling Windows.
          </p>
          <div
            style={{
              fontFamily: 'monospace',
              fontSize: '15px',
              fontWeight: 800,
              letterSpacing: '0.8px',
              background: 'var(--bg-main)',
              border: '1px dashed #64748B',
              borderRadius: '8px',
              padding: '12px',
              textAlign: 'center',
              marginBottom: '12px'
            }}
          >
            {revealedKeyModal.key}
          </div>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(revealedKeyModal.key)
                  setRevealedKeyModal((prev) => ({ ...prev, copied: true }))
                } catch (_) {}
              }}
            >
              {revealedKeyModal.copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{revealedKeyModal.copied ? 'Copied!' : 'Copy Key'}</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              onClick={handleDownloadRecoverySheet}
            >
              <Download size={13} />
              <span>Save Recovery Sheet (.txt)</span>
            </button>
          </div>
        </Modal>
      )}

      {/* Add User Modal */}
      {isAdmin && isAddUserOpen && (
        <Modal
          isOpen={true}
          title="Add Staff User Account"
          onClose={() => setIsAddUserOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAddUserOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateUser}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Creating...' : 'Create Account'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleCreateUser}>
            <div className="form-group">
              <label className="form-label">Full Display Name <span className="req">*</span></label>
              <input
                type="text"
                className="form-input"
                value={userForm.displayName}
                onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                placeholder="e.g. Kasun Silva"
                required
                autoFocus
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Username <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  placeholder="e.g. kasun"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Role Access Level <span className="req">*</span></label>
                <select
                  className="form-select"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="admin_owner">Administrator / Owner</option>
                  <option value="receptionist_service_advisor">Receptionist / Service Advisor</option>
                  <option value="mechanic">Mechanic</option>
                  <option value="inventory_billing">Inventory / Billing Staff</option>
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Initial Password <span className="req">*</span></label>
              <input
                type="password"
                className="form-input"
                value={userForm.password}
                onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                placeholder="Enter account password (min 8 chars)"
                required
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Edit User Modal */}
      {isAdmin && editingUser && (
        <Modal
          isOpen={true}
          title={`Edit User: ${editingUser.displayName}`}
          onClose={() => setEditingUser(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingUser(null)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleUpdateUser}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Update Account'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleUpdateUser}>
            <div className="form-group">
              <label className="form-label">Full Display Name <span className="req">*</span></label>
              <input
                type="text"
                className="form-input"
                value={userForm.displayName}
                onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                required
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Role Access Level</label>
                <select
                  className="form-select"
                  value={userForm.role}
                  onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                >
                  <option value="admin_owner">Administrator / Owner</option>
                  <option value="receptionist_service_advisor">Receptionist / Service Advisor</option>
                  <option value="mechanic">Mechanic</option>
                  <option value="inventory_billing">Inventory / Billing Staff</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Account Status</label>
                <select
                  className="form-select"
                  value={userForm.isActive}
                  onChange={(e) => setUserForm({ ...userForm, isActive: parseInt(e.target.value, 10) })}
                >
                  <option value={1}>Active</option>
                  <option value={0}>Inactive / Suspended</option>
                </select>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Change Password Modal */}
      {isPasswordModalOpen && selectedUserForPassword && (
        <Modal
          isOpen={true}
          title={`Change Password for: ${selectedUserForPassword.displayName}`}
          onClose={() => {
            setIsPasswordModalOpen(false)
            setSelectedUserForPassword(null)
          }}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setIsPasswordModalOpen(false)
                  setSelectedUserForPassword(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleChangePassword}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleChangePassword}>
            {selectedUserForPassword?.id === currentUser?.id && (
              <div className="form-group">
                <label className="form-label">Current Password <span className="req">*</span></label>
                <input
                  type="password"
                  className="form-input"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                  required
                  autoFocus
                />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">New Password <span className="req">*</span></label>
              <input
                type="password"
                className="form-input"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                placeholder="Minimum 8 characters"
                required
                autoFocus={selectedUserForPassword?.id !== currentUser?.id}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Confirm New Password <span className="req">*</span></label>
              <input
                type="password"
                className="form-input"
                value={passwordForm.confirmPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                placeholder="Repeat new password"
                required
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
