import React, { useEffect, useState } from 'react'
import {
  CheckCircle2,
  Key,
  Save,
  Upload,
  FolderOpen,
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
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { StepUpAuthModal } from '../components/StepUpAuthModal'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'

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

  const [stepUpState, setStepUpState] = useState(null)
  const [restoreTarget, setRestoreTarget] = useState(null)
  const [pendingAutoDirInspect, setPendingAutoDirInspect] = useState(null)
  const [sameDiskAckModal, setSameDiskAckModal] = useState(false)
  const [revealedKeyModal, setRevealedKeyModal] = useState({ open: false, key: '', copied: false, needsAck: false })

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
      toast.success('Station settings saved.')
      if (onSecurityStateChanged) onSecurityStateChanged()
      setTimeout(() => setSaveSuccess(false), 3000)
    } catch (err) {
      toast.error(err.message || 'Failed to save settings.')
    }
  }

  const handleCreateBackup = async () => {
    setBackupMessage('')
    setBackupError('')
    try {
      const res = await window.omega.backup.create()
      setBackupMessage(`Encrypted backup created: ${res.fileName}`)
      toast.success(`Encrypted backup created: ${res.fileName}`)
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
      toast.success('Weekly USB backup created.')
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
        toast.success('Auto-backup folder configured and initial snapshot created.')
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
        toast.success('Automatic backup snapshot created.')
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
      toast.error(err.message || 'Failed to open backup folder.')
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
        toast.success('Database restored and integrity verified! Refreshing application data...')
        if (onDatabaseRestored) {
          onDatabaseRestored()
        } else {
          window.location.reload()
        }
      } else {
        toast.warning('Database restored with warnings. Please inspect data integrity.')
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
      toast.success('Recovery Key confirmed as stored safely.')
      await loadSettingsData()
      if (onSecurityStateChanged) onSecurityStateChanged()
    } catch (err) {
      setBackupError(err.message || 'Failed to confirm Recovery Key.')
    }
  }

  const handleDownloadRecoverySheet = () => {
    if (!revealedKeyModal.key) return
    const content = [
      'OMEGA ENGINEERS SERVICE STATION - DATABASE RECOVERY KEY',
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
      toast.success('Staff account created.')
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
      toast.success('Staff account updated.')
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
      toast.success('Password updated successfully!')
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
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="m-0 text-[18px] font-extrabold text-foreground">
            {isAdmin ? 'System Settings & Maintenance' : 'Account Settings'}
          </h2>
          <div className="text-[12px] text-muted-foreground">
            {isAdmin
              ? 'Workshop settings, backups, staff accounts, and security log.'
              : 'View your account details and update your login password.'}
          </div>
        </div>
      </div>

      {!isAdmin ? (
        <div className="max-w-[560px]">
          <Card>
            <CardHeader>
              <CardTitle>My Account &amp; Password</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-[10px] border border-border bg-background p-3.5">
                <div className="text-[15px] font-bold text-foreground">
                  {currentUser?.displayName || 'User'}
                </div>
                <div className="mt-0.5 text-[13px] text-muted-foreground">
                  Username: <strong className="text-foreground">{currentUser?.username}</strong>
                </div>
                <div className="mt-1.5 text-[12px] font-semibold capitalize text-primary">
                  Role: {currentUser?.role ? currentUser.role.replace(/_/g, ' ') : ''}
                </div>
              </div>

              <Button
                onClick={() => {
                  setFormError('')
                  setSelectedUserForPassword(currentUser)
                  setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' })
                  setIsPasswordModalOpen(true)
                }}
              >
                <Key size={14} />
                <span>Change My Password</span>
              </Button>
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.25fr_1fr]">
          {/* Left Column */}
          <div className="space-y-5">
            {/* General Station Settings */}
            <Card>
              <CardHeader>
                <CardTitle>General Service Station Information</CardTitle>
              </CardHeader>
              <CardContent>
                {saveSuccess && (
                  <Alert variant="success" className="mb-3.5 flex items-center gap-1.5 py-2">
                    <CheckCircle2 size={14} />
                    <span>Settings saved successfully.</span>
                  </Alert>
                )}

                <form onSubmit={handleSaveSettings} className="space-y-4">
                  <div>
                    <Label>Service Station Name</Label>
                    <Input
                      type="text"
                      value={settings.station_name || ''}
                      onChange={(e) => setSettings({ ...settings, station_name: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <Label>Company / Entity Name</Label>
                      <Input
                        type="text"
                        value={settings.company_name || ''}
                        onChange={(e) => setSettings({ ...settings, company_name: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Station Contact Phone</Label>
                      <Input
                        type="text"
                        value={settings.station_phone || ''}
                        onChange={(e) => setSettings({ ...settings, station_phone: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <Label>Station Address</Label>
                    <Input
                      type="text"
                      value={settings.station_address || ''}
                      onChange={(e) => setSettings({ ...settings, station_address: e.target.value })}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <Label>Daily Appointment Capacity</Label>
                      <Input
                        type="number"
                        value={settings.appointment_daily_capacity || '8'}
                        onChange={(e) => setSettings({ ...settings, appointment_daily_capacity: e.target.value })}
                      />
                    </div>
                    <div>
                      <Label>Currency Symbol</Label>
                      <Input
                        type="text"
                        value={settings.currency_symbol || 'Rs.'}
                        onChange={(e) => setSettings({ ...settings, currency_symbol: e.target.value })}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                    <div>
                      <Label>Idle Terminal Auto-Lock</Label>
                      <Select
                        value={String(settings.idle_lock_minutes ?? '15')}
                        onValueChange={(val) => setSettings({ ...settings, idle_lock_minutes: val })}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="5">After 5 minutes</SelectItem>
                          <SelectItem value="10">After 10 minutes</SelectItem>
                          <SelectItem value="15">After 15 minutes (Recommended)</SelectItem>
                          <SelectItem value="30">After 30 minutes</SelectItem>
                          <SelectItem value="60">After 60 minutes</SelectItem>
                          <SelectItem value="0">Disabled</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="flex items-end pb-2">
                      <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold">
                        <Checkbox
                          checked={settings.auto_backup_on_exit === 'true' || settings.auto_backup_on_exit === true}
                          onCheckedChange={(checked) => setSettings({ ...settings, auto_backup_on_exit: String(Boolean(checked)) })}
                        />
                        <span>Auto-backup on application close</span>
                      </label>
                    </div>
                  </div>

                  <Button type="submit">Save Station Settings</Button>
                </form>
              </CardContent>
            </Card>

            {/* Database Protection & Recovery Key */}
            <Card id="settings-security-encryption">
              <CardHeader>
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-success-foreground" />
                  <CardTitle>Database Protection &amp; Recovery Key</CardTitle>
                </div>
                <Badge status="available" text="Database Protected" />
              </CardHeader>
              <CardContent>
                <p className="m-0 mb-3 text-[12px] leading-[1.5] text-muted-foreground">
                  Your database and backup files are locked with encryption so they cannot be opened or edited directly on this PC.
                </p>

                {backupStatus?.keyStatus?.initialized && !backupStatus.keyStatus.recoveryKeyAcknowledged ? (
                  <Alert variant="destructive" className="border-[#FCA5A5] bg-[#FEF2F2] text-[#991B1B]">
                    <AlertTitle>
                      <ShieldAlert size={14} className="text-[#DC2626]" />
                      <span>Save Your Recovery Key</span>
                    </AlertTitle>
                    <AlertDescription className="space-y-2">
                      <div>Keep a copy of your Recovery Key so you can restore backups on another PC.</div>
                      <Button size="sm" variant="destructive" onClick={handleViewRecoveryKey}>
                        View &amp; Save Recovery Key
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-success-foreground">
                      <CheckCircle2 size={14} />
                      <span>Recovery Key saved</span>
                    </div>
                    <Button size="sm" variant="secondary" onClick={handleViewRecoveryKey}>
                      <Key size={13} />
                      <span>View / Print Recovery Key</span>
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Backups & Restore */}
            <Card id="settings-auto-backup">
              <CardHeader>
                <div>
                  <CardTitle>Backups &amp; Restore</CardTitle>
                  <div className="text-[12px] text-muted-foreground">
                    Daily auto backups, weekly USB backups, and restore
                  </div>
                </div>
              </CardHeader>
              <CardContent className="space-y-3.5">
                {backupMessage && (
                  <Alert variant="success" className="flex items-center gap-1.5 py-2">
                    <CheckCircle2 size={14} />
                    <span>{backupMessage}</span>
                  </Alert>
                )}

                {backupError && (
                  <Alert variant="destructive" className="py-2">
                    {backupError}
                  </Alert>
                )}

                {/* 24h Auto-Backup Box */}
                <div className="rounded-[10px] border border-border bg-background px-3.5 py-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                      <HardDrive size={15} className="text-primary" />
                      <span>Daily Auto Backup Folder</span>
                    </div>
                    {backupStatus?.autoConfigured ? (
                      <Badge status="available" text={`Configured (Keep ${backupStatus.retentionCount})`} />
                    ) : (
                      <Badge status="cancelled" text="Not Configured" />
                    )}
                  </div>

                  <div className="mb-2 break-all rounded-[6px] border border-border bg-card px-2.5 py-1.5 font-mono text-[12px]">
                    {backupStatus?.autoBackupDir || 'No auto-backup folder selected'}
                  </div>

                  {backupStatus?.autoDirInspection?.requiresAcknowledgement && (
                    <Alert variant="warning" className="mb-2 flex items-start gap-1.5 border-[#F59E0B] bg-[#FEF3C7] py-2 text-[11px] text-[#92400E]">
                      <AlertTriangle size={14} className="mt-0.5 shrink-0" />
                      <div>
                        <strong>Same-Disk Warning:</strong> {backupStatus.autoDirInspection.warningMessage}
                      </div>
                    </Alert>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-[11px] text-muted-foreground">
                      Last auto-backup:{' '}
                      <strong className="text-foreground">
                        {backupStatus?.lastAutoAt
                          ? backupStatus.lastAutoAt.slice(0, 19).replace('T', ' ')
                          : 'Never'}
                      </strong>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="secondary" onClick={handleChooseAutoBackupFolder}>
                        Change Folder...
                      </Button>
                      <Button size="sm" onClick={handleRunAutoBackupNow}>
                        Run Auto Backup Now
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Weekly External USB Drive Backup Box */}
                <div id="settings-external-backup" className="rounded-[10px] border border-border bg-background px-3.5 py-3">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="inline-flex items-center gap-1.5 text-[13px] font-bold">
                      <Usb size={15} className="text-primary" />
                      <span>Weekly USB Drive Backup</span>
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

                  <div className="mb-2 text-[11px] text-muted-foreground">
                    Last external USB backup:{' '}
                    <strong className="text-foreground">
                      {backupStatus?.lastExternalAt
                        ? `${backupStatus.lastExternalAt.slice(0, 16).replace('T', ' ')}${backupStatus.lastExternalDrive ? ` (${backupStatus.lastExternalDrive})` : ''}`
                        : 'Never recorded. Connect a USB drive below.'}
                    </strong>
                  </div>

                  <div className="mb-2 flex flex-wrap items-center gap-2">
                    <Button size="sm" variant="secondary" onClick={refreshExternalDrives} disabled={loadingDrives}>
                      <RefreshCw size={12} />
                      <span>{loadingDrives ? 'Scanning...' : 'Refresh USB Drives'}</span>
                    </Button>
                    <Button size="sm" variant="secondary" onClick={() => handleCreateExternalBackup(null)}>
                      Choose External Folder...
                    </Button>
                  </div>

                  {externalDrives.length === 0 ? (
                    <div className="text-[11px] italic text-muted-foreground">
                      No removable USB drive detected. Plug in a USB drive and click &quot;Refresh USB Drives&quot;.
                    </div>
                  ) : (
                    <div className="flex flex-col gap-1.5">
                      {externalDrives.map((d) => (
                        <div
                          key={d.driveLetter}
                          className="flex items-center justify-between gap-2 rounded-[6px] border border-border bg-card px-2.5 py-1.5 text-[12px]"
                        >
                          <div>
                            <strong>{d.driveLetter}</strong> — {d.volumeName}{' '}
                            <span className="text-[11px] text-muted-foreground">
                              ({d.model}, {d.freeSpaceBytes ? `${formatFileSize(d.freeSpaceBytes)} free` : 'ready'})
                            </span>
                          </div>
                          <Button size="sm" onClick={() => handleCreateExternalBackup(d.defaultBackupDir)}>
                            Back Up to {d.driveLetter}
                          </Button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Manual Snapshot & Restore Buttons */}
                <div className="flex flex-wrap gap-2.5">
                  <Button onClick={handleCreateBackup}>
                    <Save size={14} />
                    <span>Create Manual Backup Now</span>
                  </Button>
                  <Button variant="secondary" onClick={() => startRestoreFlow()}>
                    <Upload size={14} />
                    <span>Restore from File...</span>
                  </Button>
                  <Button variant="secondary" onClick={handleOpenBackupFolder}>
                    <FolderOpen size={14} />
                    <span>Open Backups Folder</span>
                  </Button>
                </div>

                <div>
                  <div className="mb-2 text-[13px] font-bold">
                    Available Snapshot Backups ({backups.length})
                  </div>

                  {backups.length === 0 ? (
                    <p className="m-0 rounded-[6px] bg-background p-3 text-[12px] text-muted-foreground">
                      No backups yet. Click &quot;Create Manual Backup Now&quot; to make your first backup.
                    </p>
                  ) : (
                    <div className="max-h-[220px] overflow-y-auto rounded-[10px] border border-border">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Backup File</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Size</TableHead>
                            <TableHead>Created</TableHead>
                            <TableHead>Action</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {backups.map((b, idx) => (
                            <TableRow key={idx}>
                              <TableCell className="text-[11px] font-semibold">
                                <div>{b.fileName}</div>
                                <div className="text-[10px] font-normal text-muted-foreground">
                                  {b.format === 'obak' ? 'Protected (.obak)' : 'Old Format (.db)'}
                                </div>
                              </TableCell>
                              <TableCell className="text-[11px] capitalize">{b.backupType || 'manual'}</TableCell>
                              <TableCell className="text-[11px] text-muted-foreground">{formatFileSize(b.sizeBytes)}</TableCell>
                              <TableCell className="text-[11px] text-muted-foreground">
                                {b.createdAt ? b.createdAt.slice(0, 16).replace('T', ' ') : ''}
                              </TableCell>
                              <TableCell>
                                <Button size="xs" variant="secondary" onClick={() => startRestoreFlow(b.filePath)}>
                                  Restore
                                </Button>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Right Column */}
          <div className="space-y-5">
            {/* Staff User Management */}
            <Card className="overflow-hidden">
              <CardHeader>
                <CardTitle>Staff User Management</CardTitle>
                <Button
                  size="sm"
                  onClick={() => {
                    setFormError('')
                    setUserForm({ username: '', displayName: '', role: 'receptionist_service_advisor', password: '' })
                    setIsAddUserOpen(true)
                  }}
                >
                  <Plus size={13} />
                  <span>Add User</span>
                </Button>
              </CardHeader>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Display Name</TableHead>
                      <TableHead>Username</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell className="font-bold">{u.displayName}</TableCell>
                        <TableCell className="text-muted-foreground">{u.username}</TableCell>
                        <TableCell>
                          <span className="text-[11px] font-semibold capitalize text-primary">
                            {u.role ? u.role.replace(/_/g, ' ') : ''}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            status={u.isActive ? 'available' : 'off_duty'}
                            text={u.isActive ? 'Active' : 'Inactive'}
                          />
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <Button
                              size="xs"
                              variant="secondary"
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
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="secondary"
                              className="h-6.5 w-6.5"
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
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>

            {/* Security & Action Audit Log */}
            <Card id="settings-audit-log">
              <CardHeader className="flex-wrap">
                <CardTitle>Security &amp; Action Audit Log</CardTitle>
                <Button size="sm" variant="secondary" onClick={handleVerifyAuditIntegrity}>
                  <ShieldCheck size={13} />
                  <span>Check Audit Integrity</span>
                </Button>
              </CardHeader>
              <CardContent className="space-y-3">
                {auditVerification && (
                  <Alert
                    variant={auditVerification.valid ? 'success' : 'destructive'}
                    className={
                      auditVerification.valid
                        ? 'flex items-center gap-1.5 border-[#A7F3D0] bg-[#ECFDF5] py-2 text-[11px] font-semibold text-[#065F46]'
                        : 'flex items-center gap-1.5 border-[#FECACA] bg-[#FEF2F2] py-2 text-[11px] font-semibold text-[#991B1B]'
                    }
                  >
                    {auditVerification.valid ? <CheckCircle2 size={14} /> : <ShieldAlert size={14} />}
                    <span>
                      {auditVerification.valid
                        ? `Audit Log Verified (${auditVerification.chainedRows} entries checked)`
                        : auditVerification.reason}
                    </span>
                  </Alert>
                )}

                <div className="max-h-[300px] overflow-y-auto rounded-[10px] border border-border">
                  {auditLogs.length === 0 ? (
                    <p className="m-0 p-4 text-[12px] text-muted-foreground">
                      No recent audit log actions.
                    </p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Time</TableHead>
                          <TableHead>User</TableHead>
                          <TableHead>Action</TableHead>
                          <TableHead>Target</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {auditLogs.map((log) => (
                          <TableRow key={log.id}>
                            <TableCell className="text-[10px] text-muted-foreground">
                              {log.createdAt ? log.createdAt.slice(0, 16).replace('T', ' ') : ''}
                            </TableCell>
                            <TableCell className="text-[11px] font-semibold">
                              {log.displayName || log.username || 'System'}
                            </TableCell>
                            <TableCell className="text-[11px] font-semibold text-primary">
                              {log.action}
                            </TableCell>
                            <TableCell className="text-[11px] text-muted-foreground">
                              {log.entityType} #{log.entityId}
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      )}

      {/* Disk Inspection Confirmation Modal */}
      {isAdmin && pendingAutoDirInspect && (
        <Modal
          isOpen={true}
          title="Inspect Selected Auto-Backup Folder"
          onClose={() => setPendingAutoDirInspect(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPendingAutoDirInspect(null)}>
                Cancel
              </Button>
              <Button onClick={handleConfirmAutoFolderWithStepUp}>
                Continue
              </Button>
            </>
          }
        >
          <div className="mb-3 break-all rounded-[6px] bg-background px-2.5 py-2 font-mono text-[12px]">
            {pendingAutoDirInspect.dirPath}
          </div>

          <Alert
            variant={pendingAutoDirInspect.inspection?.requiresAcknowledgement ? 'warning' : 'success'}
            className={
              pendingAutoDirInspect.inspection?.requiresAcknowledgement
                ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                : 'border-[#10B981] bg-[#ECFDF5] text-[#065F46]'
            }
          >
            <AlertTitle>
              {pendingAutoDirInspect.inspection?.requiresAcknowledgement ? (
                <AlertTriangle size={14} />
              ) : (
                <CheckCircle2 size={14} />
              )}
              <span>{pendingAutoDirInspect.inspection?.warningTitle || 'Separate Drive Verified'}</span>
            </AlertTitle>
            <AlertDescription>
              {pendingAutoDirInspect.inspection?.warningMessage && (
                <p className="m-0 mb-2">{pendingAutoDirInspect.inspection.warningMessage}</p>
              )}
              {pendingAutoDirInspect.inspection?.requiresAcknowledgement && (
                <label className="flex cursor-pointer items-start gap-2 font-bold">
                  <Checkbox
                    checked={sameDiskAckModal}
                    onCheckedChange={(checked) => setSameDiskAckModal(Boolean(checked))}
                    className="mt-0.5"
                  />
                  <span>I understand both drives share the same hardware/drive and want to use this location anyway.</span>
                </label>
              )}
            </AlertDescription>
          </Alert>
        </Modal>
      )}

      {/* Step-Up Admin Auth Modals */}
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
              <Button
                variant="secondary"
                onClick={() => setRevealedKeyModal({ open: false, key: '', copied: false, needsAck: false })}
              >
                Close
              </Button>
              {revealedKeyModal.needsAck && (
                <Button onClick={handleAcknowledgeRecoveryKey}>
                  Confirm I Saved This Key
                </Button>
              )}
            </>
          }
        >
          <p className="mt-0 text-[12px] text-muted-foreground">
            Keep this key somewhere safe outside this PC. You will need it to restore a backup on another computer.
          </p>
          <div className="mb-3 rounded-[8px] border border-dashed border-[#64748B] bg-background p-3 text-center font-mono text-[15px] font-extrabold tracking-[0.8px]">
            {revealedKeyModal.key}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant="secondary"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(revealedKeyModal.key)
                  setRevealedKeyModal((prev) => ({ ...prev, copied: true }))
                } catch (_) {}
              }}
            >
              {revealedKeyModal.copied ? <Check size={13} /> : <Copy size={13} />}
              <span>{revealedKeyModal.copied ? 'Copied!' : 'Copy Key'}</span>
            </Button>
            <Button size="sm" variant="secondary" onClick={handleDownloadRecoverySheet}>
              <Download size={13} />
              <span>Save Recovery Sheet (.txt)</span>
            </Button>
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
              <Button variant="secondary" onClick={() => setIsAddUserOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleCreateUser} disabled={isSubmitting}>
                {isSubmitting ? 'Creating...' : 'Create Account'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleCreateUser} className="space-y-4">
            <div>
              <Label required>Full Display Name</Label>
              <Input
                type="text"
                value={userForm.displayName}
                onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                placeholder="e.g. Kasun Silva"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Username</Label>
                <Input
                  type="text"
                  value={userForm.username}
                  onChange={(e) => setUserForm({ ...userForm, username: e.target.value })}
                  placeholder="e.g. kasun"
                  required
                />
              </div>
              <div>
                <Label required>Role Access Level</Label>
                <Select value={userForm.role} onValueChange={(val) => setUserForm({ ...userForm, role: val })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin_owner">Administrator / Owner</SelectItem>
                    <SelectItem value="receptionist_service_advisor">Receptionist / Service Advisor</SelectItem>
                    <SelectItem value="mechanic">Mechanic</SelectItem>
                    <SelectItem value="inventory_billing">Inventory / Billing Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label required>Initial Password</Label>
              <Input
                type="password"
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
              <Button variant="secondary" onClick={() => setEditingUser(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleUpdateUser} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Update Account'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleUpdateUser} className="space-y-4">
            <div>
              <Label required>Full Display Name</Label>
              <Input
                type="text"
                value={userForm.displayName}
                onChange={(e) => setUserForm({ ...userForm, displayName: e.target.value })}
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Role Access Level</Label>
                <Select value={userForm.role} onValueChange={(val) => setUserForm({ ...userForm, role: val })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="admin_owner">Administrator / Owner</SelectItem>
                    <SelectItem value="receptionist_service_advisor">Receptionist / Service Advisor</SelectItem>
                    <SelectItem value="mechanic">Mechanic</SelectItem>
                    <SelectItem value="inventory_billing">Inventory / Billing Staff</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Account Status</Label>
                <Select
                  value={String(userForm.isActive)}
                  onValueChange={(val) => setUserForm({ ...userForm, isActive: parseInt(val, 10) })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Active</SelectItem>
                    <SelectItem value="0">Inactive / Suspended</SelectItem>
                  </SelectContent>
                </Select>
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
              <Button
                variant="secondary"
                onClick={() => {
                  setIsPasswordModalOpen(false)
                  setSelectedUserForPassword(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button onClick={handleChangePassword} disabled={isSubmitting}>
                {isSubmitting ? 'Updating...' : 'Update Password'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleChangePassword} className="space-y-4">
            {selectedUserForPassword?.id === currentUser?.id && (
              <div>
                <Label required>Current Password</Label>
                <Input
                  type="password"
                  value={passwordForm.currentPassword}
                  onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                  placeholder="Enter current password"
                  required
                  autoFocus
                />
              </div>
            )}
            <div>
              <Label required>New Password</Label>
              <Input
                type="password"
                value={passwordForm.newPassword}
                onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                placeholder="Minimum 8 characters"
                required
                autoFocus={selectedUserForPassword?.id !== currentUser?.id}
              />
            </div>
            <div>
              <Label required>Confirm New Password</Label>
              <Input
                type="password"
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
