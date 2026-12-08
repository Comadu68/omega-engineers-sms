import React, { useEffect, useState } from 'react'
import { ShieldAlert, KeyRound, AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'

export const StepUpAuthModal = ({
  isOpen,
  title = 'Administrator Verification Required',
  description = 'Enter your Administrator password to authorize this sensitive operation.',
  confirmLabel = 'Verify & Continue',
  requireRecoveryKey = false,
  legacyPlaintextWarning = false,
  onCancel,
  onConfirm
}) => {
  const [adminPassword, setAdminPassword] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [allowLegacyPlaintext, setAllowLegacyPlaintext] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setAdminPassword('')
      setRecoveryKey('')
      setAllowLegacyPlaintext(false)
      setError('')
      setSubmitting(false)
    }
  }, [isOpen, requireRecoveryKey, legacyPlaintextWarning])

  if (!isOpen) return null

  const handleSubmit = async (e) => {
    if (e) e.preventDefault()
    setError('')

    if (!adminPassword) {
      setError('Administrator password is required.')
      return
    }
    if (requireRecoveryKey && !recoveryKey.trim()) {
      setError('Recovery Key is required to unlock backups from another PC.')
      return
    }
    if (legacyPlaintextWarning && !allowLegacyPlaintext) {
      setError('Please confirm that you want to restore an unencrypted legacy .db backup.')
      return
    }

    try {
      setSubmitting(true)
      await onConfirm({
        adminPassword,
        recoveryKey: recoveryKey.trim(),
        allowLegacyPlaintext
      })
    } catch (err) {
      setError(err?.message || 'Verification failed.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Modal
      isOpen={true}
      title={title}
      onClose={() => !submitting && onCancel()}
      footer={
        <>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={submitting}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleSubmit}
            disabled={submitting}
          >
            {submitting ? 'Verifying...' : confirmLabel}
          </button>
        </>
      }
    >
      <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', marginBottom: '14px', fontSize: '13px', color: 'var(--text-muted)' }}>
        <ShieldAlert size={18} color="var(--primary)" style={{ flexShrink: 0, marginTop: '2px' }} />
        <div>{description}</div>
      </div>

      {legacyPlaintextWarning && (
        <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', color: '#92400E', padding: '10px 12px', borderRadius: '8px', fontSize: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, marginBottom: '6px' }}>
            <AlertTriangle size={14} />
            <span>Unencrypted Legacy .db Backup</span>
          </div>
          <p style={{ margin: '0 0 8px 0' }}>
            This file uses the older unencrypted SQLite format without a cryptographic checksum. Upon restore, it will automatically be encrypted with this installation&apos;s security key.
          </p>
          <label style={{ display: 'flex', alignItems: 'flex-start', gap: '8px', cursor: 'pointer', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={allowLegacyPlaintext}
              onChange={(e) => setAllowLegacyPlaintext(e.target.checked)}
              style={{ marginTop: '2px' }}
            />
            <span>I understand and want to restore and encrypt this legacy backup file.</span>
          </label>
        </div>
      )}

      {error && (
        <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px 12px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit}>
        {requireRecoveryKey && (
          <div className="form-group">
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
              <KeyRound size={13} />
              <span>Cross-PC Recovery Key <span className="req">*</span></span>
            </label>
            <input
              type="text"
              className="form-input"
              style={{ fontFamily: 'monospace', letterSpacing: '0.5px', textTransform: 'uppercase' }}
              value={recoveryKey}
              onChange={(e) => setRecoveryKey(e.target.value)}
              placeholder="OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX"
              disabled={submitting}
              autoFocus
            />
            <div className="form-help">
              Required because this backup belongs to another PC or previous installation.
            </div>
          </div>
        )}

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label className="form-label">Administrator Password <span className="req">*</span></label>
          <input
            type="password"
            className="form-input"
            value={adminPassword}
            onChange={(e) => setAdminPassword(e.target.value)}
            placeholder="Enter your Administrator password"
            disabled={submitting}
            autoFocus={!requireRecoveryKey}
          />
        </div>
      </form>
    </Modal>
  )
}
