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
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { cn } from '@/lib/utils'

export const FirstRunSetup = ({ onSetupComplete }) => {
  const [step, setStep] = useState(1)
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
      'OMEGA ENGINEERS SERVICE STATION - DATABASE RECOVERY KEY',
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
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#1C3150_0%,#000A31_100%)] p-6">
      <Card
        className={cn(
          'w-full rounded-[18px] border-0 shadow-[0_20px_48px_rgba(0,0,0,0.28)]',
          step === 1 ? 'max-w-[440px]' : 'max-w-[620px]'
        )}
      >
        <CardContent className="p-8">
          <div className="mb-5.5 text-center">
            <div className="mb-3 inline-flex h-14 w-14 items-center justify-center rounded-[14px] bg-primary text-white">
              <ShieldCheck size={28} />
            </div>
            <div className="mb-1 text-[11px] font-bold uppercase tracking-[0.6px] text-primary">
              Step {step} of 2
            </div>
            <Progress value={step === 1 ? 50 : 100} className="mx-auto mb-3 h-1.5 max-w-[160px]" />
            <h2 className="m-0 mb-1.5 text-[20px] font-bold text-foreground">
              {step === 1 ? 'Initial System Setup' : 'Backup & Recovery Key Setup'}
            </h2>
            <p className="m-0 text-[13px] text-muted-foreground">
              {step === 1
                ? 'Create your Administrator account to get started.'
                : 'Save your Recovery Key and pick a folder for daily auto backups.'}
            </p>
          </div>

          {error && (
            <Alert variant="destructive" className="mb-4">
              {error}
            </Alert>
          )}

          {step === 1 ? (
            <form onSubmit={handleStep1Submit} className="space-y-4">
              <div>
                <Label required>Full Name / Display Name</Label>
                <Input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Service Station Owner"
                  disabled={isSubmitting}
                  autoFocus
                />
              </div>

              <div>
                <Label required>Username</Label>
                <Input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="e.g. admin"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label required>Password</Label>
                <PasswordInput
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  disabled={isSubmitting}
                />
              </div>

              <div>
                <Label required>Confirm Password</Label>
                <PasswordInput
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  disabled={isSubmitting}
                />
              </div>

              <Button
                type="submit"
                className="mt-2.5 h-[42px] w-full"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Creating Account...' : (
                  <>
                    <span>Continue to Security &amp; Backup</span>
                    <ArrowRight size={15} />
                  </>
                )}
              </Button>
            </form>
          ) : (
            <div className="space-y-4.5">
              {recoveryKey && (
                <div className="rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] p-3.5">
                  <div className="mb-1 text-[13px] font-bold text-[#0F172A]">
                    1. Recovery Key
                  </div>
                  <p className="m-0 mb-2.5 text-[12px] text-[#475569]">
                    Save this key outside this PC. You will need it to restore backups on another computer.
                  </p>
                  <div className="mb-2.5 rounded-[8px] border border-dashed border-[#64748B] bg-white px-3 py-2.5 text-center font-mono text-[14px] font-extrabold tracking-[0.8px] text-[#1E293B]">
                    {recoveryKey}
                  </div>
                  <div className="mb-2.5 flex flex-wrap gap-2">
                    <Button size="sm" variant="secondary" onClick={handleCopyRecoveryKey}>
                      {copiedKey ? <Check size={13} /> : <Copy size={13} />}
                      <span>{copiedKey ? 'Copied!' : 'Copy Key'}</span>
                    </Button>
                    <Button size="sm" variant="secondary" onClick={handleDownloadRecoveryFile}>
                      <Download size={13} />
                      <span>Save Recovery Sheet (.txt)</span>
                    </Button>
                  </div>
                  <label className="flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-[#1E293B]">
                    <Checkbox
                      checked={recoveryAck}
                      onCheckedChange={(checked) => setRecoveryAck(Boolean(checked))}
                    />
                    <span>I saved this Recovery Key in a safe place</span>
                  </label>
                </div>
              )}

              <div className="rounded-[10px] border border-[#CBD5E1] bg-[#F8FAFC] p-3.5">
                <div className="mb-1 text-[13px] font-bold text-[#0F172A]">
                  2. Daily Auto Backup Folder
                </div>
                <p className="m-0 mb-2.5 text-[12px] text-[#475569]">
                  Pick a backup folder (a separate drive is safer). Backups run automatically every 24 hours.
                </p>

                <div className="mb-2.5 flex gap-2">
                  <Input
                    type="text"
                    value={backupDir}
                    readOnly
                    placeholder="No folder selected yet..."
                    className="flex-1 bg-white text-[12px]"
                  />
                  <Button
                    variant="secondary"
                    onClick={handleBrowseFolder}
                    disabled={isSubmitting}
                  >
                    <FolderOpen size={14} />
                    <span>Browse Folder...</span>
                  </Button>
                </div>

                {pathInspection && (
                  <Alert
                    variant={pathInspection.requiresAcknowledgement ? 'warning' : 'success'}
                    className={
                      pathInspection.requiresAcknowledgement
                        ? 'border-[#F59E0B] bg-[#FEF3C7] text-[#92400E]'
                        : 'border-[#10B981] bg-[#ECFDF5] text-[#065F46]'
                    }
                  >
                    <AlertTitle>
                      {pathInspection.requiresAcknowledgement ? (
                        <AlertTriangle size={14} className="text-[#D97706]" />
                      ) : (
                        <CheckCircle2 size={14} className="text-[#059669]" />
                      )}
                      <span>
                        {pathInspection.warningTitle ||
                          (pathInspection.isExternal ? 'External Drive Detected (Recommended)' : 'Separate Physical Drive Detected')}
                      </span>
                    </AlertTitle>
                    <AlertDescription>
                      <div className={cn('flex items-center gap-1.5 text-[11px]', pathInspection.requiresAcknowledgement && 'mb-1.5')}>
                        <HardDrive size={12} />
                        <span>
                          Drive {pathInspection.driveLetter || '?'}
                          {pathInspection.diskIndex !== null ? ` • Physical Disk #${pathInspection.diskIndex}` : ''}
                          {pathInspection.diskModel ? ` (${pathInspection.diskModel})` : ''}
                        </span>
                      </div>
                      {pathInspection.warningMessage && (
                        <p className="m-0 mb-2 leading-[1.4]">{pathInspection.warningMessage}</p>
                      )}
                      {pathInspection.requiresAcknowledgement && (
                        <label className="flex cursor-pointer items-start gap-2 font-bold">
                          <Checkbox
                            checked={sameDiskAck}
                            onCheckedChange={(checked) => setSameDiskAck(Boolean(checked))}
                            className="mt-0.5"
                          />
                          <span>I understand the risk; use this folder anyway.</span>
                        </label>
                      )}
                    </AlertDescription>
                  </Alert>
                )}
              </div>

              <div className="flex items-center justify-between gap-2.5">
                <Button variant="secondary" onClick={handleSkipAutoBackup} disabled={isSubmitting}>
                  Skip for Now
                </Button>
                <Button onClick={handleFinishWithBackup} disabled={isSubmitting}>
                  <span>{isSubmitting ? 'Saving & Creating Backup...' : 'Finish & Run First Backup'}</span>
                  <ArrowRight size={15} />
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
