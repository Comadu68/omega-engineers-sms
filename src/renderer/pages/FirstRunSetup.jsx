import React, { useState } from 'react'
import {
  ShieldCheck,
  ArrowRight,
  FolderOpen,
  Copy,
  Check,
  Download,
  AlertTriangle,
  CheckCircle2,
  HardDrive
} from 'lucide-react'

export const FirstRunSetup = ({ onSetupComplete }) => {
  const [step, setStep] = useState(1) // 1 = Owner Account, 2 = Security & 24h Auto-Backup
  const [createdUser, setCreatedUser] = useState(null)

  // Step 1 state
  const [displayName, setDisplayName] = useState('Service Station Manager')
  const [username, setUsername] = useState('admin')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')

  // Step 2 state
  const [recoveryKey, setRecoveryKey] = useState('')
  const [copiedKey, setCopiedKey] = useState(false)
  const [recoveryAck, setRecoveryAck] = useState(false)
  const [backupDir, setBackupDir] = useState('')
  const [pathInspection, setPathInspection] = useState(null)
  const [sameDiskAck, setSameDiskAck] = useState(false)

  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleStep1Submit = async (e) => {
    e.preventDefault()
    setError('')

    if (!displayName.trim() || !username.trim() || !password) {
      setError('Please fill in all required fields.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    try {
      setIsSubmitting(true)
      const user = await window.omega.auth.setupAdmin({
        displayName: displayName.trim(),
        username: username.trim(),
        password
      })
      setCreatedUser(user)

      if (window.omega?.security?.getInitialRecoveryKey) {
        try {
          const res = await window.omega.security.getInitialRecoveryKey()
          setRecoveryKey(res?.recoveryKey || '')
        } catch (_) {}
      }

      setStep(2)
    } catch (err) {
      setError(err.message || 'Failed to complete initial setup.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleBrowseFolder = async () => {
    setError('')
    try {
      const selected = await window.omega.backup.selectFolder()
      if (!selected) return
      setBackupDir(selected)
      setSameDiskAck(false)
      if (window.omega?.backup?.inspectPath) {
        const info = await window.omega.backup.inspectPath(selected)
        setPathInspection(info)
      }
    } catch (err) {
      setError(err.message || 'Failed to inspect selected backup folder.')
    }
  }

  const handleCopyRecoveryKey = async () => {
    if (!recoveryKey) return
    try {
      await navigator.clipboard.writeText(recoveryKey)
      setCopiedKey(true)
      setTimeout(() => setCopiedKey(false), 2500)
    } catch (_) {}
  }

  const handleDownloadRecoveryFile = () => {
    if (!recoveryKey) return
    const content = [
      'OMEGA ENGINEERS SERVICE STATION — DATABASE RECOVERY KEY',
      '========================================================',
      '',
      `Recovery Key: ${recoveryKey}`,
      `Generated At: ${new Date().toISOString()}`,
      `Owner Account: ${createdUser?.username || username}`,
      '',
      'IMPORTANT:',
      '- Your POS SQLite database and .obak backups are encrypted.',
      '- Keep this Recovery Key offline in a safe place (e.g. printed sheet or USB password vault).',
      '- You will need this Recovery Key to restore backups on a new or reinstalled Windows PC.'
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

  const handleFinishWithBackup = async () => {
    setError('')
    if (!backupDir.trim()) {
      setError('Please select a 24-hour automatic backup folder, or click "Skip for Now".')
      return
    }
    if (pathInspection?.requiresAcknowledgement && !sameDiskAck) {
      setError('Please check the storage risk confirmation box to use this drive, or pick another drive.')
      return
    }

    try {
      setIsSubmitting(true)
      if (recoveryAck && window.omega?.security?.acknowledgeRecoveryKey) {
        await window.omega.security.acknowledgeRecoveryKey()
      }
      await window.omega.backup.setAutoConfig({
        dirPath: backupDir.trim(),
        sameDiskAcknowledged: sameDiskAck,
        runImmediateBackup: true
      })
      if (window.omega?.security?.finishFirstRunSetup) {
        await window.omega.security.finishFirstRunSetup()
      }
      onSetupComplete(createdUser)
    } catch (err) {
      setError(err.message || 'Failed to save automatic backup configuration.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSkipAutoBackup = async () => {
    setError('')
    try {
      setIsSubmitting(true)
      if (recoveryAck && window.omega?.security?.acknowledgeRecoveryKey) {
        await window.omega.security.acknowledgeRecoveryKey()
      }
      if (window.omega?.backup?.skipAutoSetup) {
        await window.omega.backup.skipAutoSetup()
      }
      if (window.omega?.security?.finishFirstRunSetup) {
        await window.omega.security.finishFirstRunSetup()
      }
      onSetupComplete(createdUser)
    } catch (err) {
      setError(err.message || 'Failed to finish setup.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: 'radial-gradient(circle at top, #1C3150 0%, #000A31 100%)',
        padding: '24px'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: step === 1 ? '440px' : '620px',
          background: '#FFFFFF',
          borderRadius: '18px',
          boxShadow: '0 20px 48px rgba(0, 0, 0, 0.28)',
          padding: '32px'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '22px' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '14px',
              background: 'var(--primary)',
              color: 'white',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '12px'
            }}
          >
            <ShieldCheck size={28} color="#FFFFFF" />
          </div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--primary)', letterSpacing: '0.6px', textTransform: 'uppercase', marginBottom: '4px' }}>
            Step {step} of 2
          </div>
          <h2 style={{ margin: '0 0 6px 0', fontSize: '20px', color: 'var(--text-main)' }}>
            {step === 1 ? 'Initial System Setup' : 'Database Encryption & Auto-Backup Setup'}
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
            {step === 1
              ? 'Create your primary Owner / Administrator account to initialize Omega Engineers Service Station.'
              : 'Save your Recovery Key and select a folder where backups will run automatically every 24 hours.'}
          </p>
        </div>

        {error && (
          <div
            style={{
              background: 'var(--danger-bg)',
              color: 'var(--danger-text)',
              border: '1px solid rgba(227, 87, 87, 0.3)',
              borderRadius: '8px',
              padding: '10px 14px',
              fontSize: '12px',
              marginBottom: '16px'
            }}
          >
            {error}
          </div>
        )}

        {step === 1 ? (
          <form onSubmit={handleStep1Submit}>
            <div className="form-group">
              <label className="form-label">
                Full Name / Display Name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g. Service Station Owner"
                disabled={isSubmitting}
                autoFocus
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Username <span className="req">*</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="e.g. admin"
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Password <span className="req">*</span>
              </label>
              <input
                type="password"
                className="form-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 8 characters"
                disabled={isSubmitting}
              />
            </div>

            <div className="form-group">
              <label className="form-label">
                Confirm Password <span className="req">*</span>
              </label>
              <input
                type="password"
                className="form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                disabled={isSubmitting}
              />
            </div>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ width: '100%', height: '42px', marginTop: '10px' }}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Creating Account...' : (
                <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                  <span>Continue to Security &amp; Backup</span>
                  <ArrowRight size={15} />
                </span>
              )}
            </button>
          </form>
        ) : (
          <div>
            {/* Recovery Key Card */}
            {recoveryKey && (
              <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '14px', marginBottom: '18px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
                  1. Encrypted Database Recovery Key
                </div>
                <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569' }}>
                  Your database is encrypted. Save or download this key so backups can be restored if this computer fails or Windows is reinstalled.
                </p>
                <div
                  style={{
                    fontFamily: 'monospace',
                    fontSize: '14px',
                    fontWeight: 800,
                    letterSpacing: '0.8px',
                    background: '#FFFFFF',
                    border: '1px dashed #64748B',
                    borderRadius: '8px',
                    padding: '10px 12px',
                    textAlign: 'center',
                    color: '#1E293B',
                    marginBottom: '10px'
                  }}
                >
                  {recoveryKey}
                </div>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '10px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={handleCopyRecoveryKey}
                  >
                    {copiedKey ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedKey ? 'Copied!' : 'Copy Key'}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                    onClick={handleDownloadRecoveryFile}
                  >
                    <Download size={13} />
                    <span>Save Recovery Sheet (.txt)</span>
                  </button>
                </div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer', fontSize: '12px', fontWeight: 600, color: '#1E293B' }}>
                  <input
                    type="checkbox"
                    checked={recoveryAck}
                    onChange={(e) => setRecoveryAck(e.target.checked)}
                    style={{ width: '15px', height: '15px' }}
                  />
                  <span>I have stored this Recovery Key safely outside this PC</span>
                </label>
              </div>
            )}

            {/* 24-Hour Auto Backup Picker */}
            <div style={{ background: '#F8FAFC', border: '1px solid #CBD5E1', borderRadius: '10px', padding: '14px', marginBottom: '18px' }}>
              <div style={{ fontSize: '13px', fontWeight: 700, color: '#0F172A', marginBottom: '4px' }}>
                2. 24-Hour Automatic Backup Folder
              </div>
              <p style={{ margin: '0 0 10px 0', fontSize: '12px', color: '#475569' }}>
                Choose a destination folder (ideally on a separate physical drive). The system will automatically back up every 24 hours.
              </p>

              <div style={{ display: 'flex', gap: '8px', marginBottom: '10px' }}>
                <input
                  type="text"
                  className="form-input"
                  value={backupDir}
                  readOnly
                  placeholder="No folder selected yet..."
                  style={{ flex: 1, fontSize: '12px', background: '#FFFFFF' }}
                />
                <button
                  type="button"
                  className="btn btn-secondary"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap' }}
                  onClick={handleBrowseFolder}
                  disabled={isSubmitting}
                >
                  <FolderOpen size={14} />
                  <span>Browse Folder...</span>
                </button>
              </div>

              {pathInspection && (
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    background: pathInspection.requiresAcknowledgement ? '#FEF3C7' : '#ECFDF5',
                    border: `1px solid ${pathInspection.requiresAcknowledgement ? '#F59E0B' : '#10B981'}`,
                    color: pathInspection.requiresAcknowledgement ? '#92400E' : '#065F46'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, marginBottom: '4px' }}>
                    {pathInspection.requiresAcknowledgement ? (
                      <AlertTriangle size={14} color="#D97706" />
                    ) : (
                      <CheckCircle2 size={14} color="#059669" />
                    )}
                    <span>
                      {pathInspection.warningTitle ||
                        (pathInspection.isExternal ? 'External Drive Detected (Recommended)' : 'Separate Physical Drive Detected')}
                    </span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', marginBottom: pathInspection.requiresAcknowledgement ? '6px' : 0 }}>
                    <HardDrive size={12} />
                    <span>
                      Drive {pathInspection.driveLetter || '?'}
                      {pathInspection.diskIndex !== null ? ` • Physical Disk #${pathInspection.diskIndex}` : ''}
                      {pathInspection.diskModel ? ` (${pathInspection.diskModel})` : ''}
                    </span>
                  </div>
                  {pathInspection.warningMessage && (
                    <p style={{ margin: '0 0 8px 0', lineHeight: 1.4 }}>{pathInspection.warningMessage}</p>
                  )}
                  {pathInspection.requiresAcknowledgement && (
                    <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontWeight: 700 }}>
                      <input
                        type="checkbox"
                        checked={sameDiskAck}
                        onChange={(e) => setSameDiskAck(e.target.checked)}
                        style={{ marginTop: '2px' }}
                      />
                      <span>I understand the hardware risk and want to use this drive anyway.</span>
                    </label>
                  )}
                </div>
              )}
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'space-between', alignItems: 'center' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleSkipAutoBackup}
                disabled={isSubmitting}
              >
                Skip for Now
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleFinishWithBackup}
                disabled={isSubmitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <span>{isSubmitting ? 'Saving & Creating Backup...' : 'Finish & Run First Backup'}</span>
                <ArrowRight size={15} />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
