import React, { useEffect, useState } from 'react'
import { ShieldAlert, KeyRound, AlertTriangle } from 'lucide-react'
import { Modal } from './Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'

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
          <Button variant="secondary" onClick={onCancel} disabled={submitting}>
            Cancel
          </Button>
          <Button onClick={handleSubmit} disabled={submitting}>
            {submitting ? 'Verifying...' : confirmLabel}
          </Button>
        </>
      }
    >
      <div className="mb-3.5 flex items-start gap-2.5 text-[13px] text-muted-foreground">
        <ShieldAlert size={18} className="mt-0.5 shrink-0 text-primary" />
        <div>{description}</div>
      </div>

      {legacyPlaintextWarning && (
        <Alert variant="warning" className="mb-3.5 border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]">
          <AlertTitle>
            <AlertTriangle size={14} />
            <span>Unencrypted Legacy .db Backup</span>
          </AlertTitle>
          <AlertDescription>
            <p className="m-0 mb-2">
              This is an older unencrypted .db backup file. Restoring it will lock it with database protection on this PC.
            </p>
            <label className="flex cursor-pointer items-start gap-2 font-semibold">
              <Checkbox
                checked={allowLegacyPlaintext}
                onCheckedChange={(checked) => setAllowLegacyPlaintext(Boolean(checked))}
                className="mt-0.5"
              />
              <span>I understand, restore this old backup file anyway.</span>
            </label>
          </AlertDescription>
        </Alert>
      )}

      {error && (
        <Alert variant="destructive" className="mb-3.5">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {requireRecoveryKey && (
          <div>
            <Label required className="flex items-center gap-1.5">
              <KeyRound size={13} />
              <span>Cross-PC Recovery Key</span>
            </Label>
            <Input
              type="text"
              className="font-mono uppercase tracking-[0.5px]"
              value={recoveryKey}
              onChange={(e) => setRecoveryKey(e.target.value)}
              placeholder="OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX"
              disabled={submitting}
              autoFocus
            />
            <div className="mt-1 text-[11px] text-muted-foreground">
              Required because this backup belongs to another PC or previous installation.
            </div>
          </div>
        )}

        <div>
          <Label required>Administrator Password</Label>
          <PasswordInput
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
