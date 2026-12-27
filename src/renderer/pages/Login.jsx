import React, { useState } from 'react'
import { KeyRound, ShieldAlert, CheckCircle2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter
} from '@/components/ui/dialog'
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'

export const Login = ({ onLoginSuccess }) => {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Offline Forgot Password modal state
  const [forgotOpen, setForgotOpen] = useState(false)
  const [resetTab, setResetTab] = useState('owner')
  const [resetUsername, setResetUsername] = useState('')
  const [recoveryKey, setRecoveryKey] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [resetError, setResetError] = useState('')
  const [isResetting, setIsResetting] = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccessMessage('')

    if (!username.trim() || !password) {
      setError('Please enter your username and password.')
      return
    }

    try {
      setIsSubmitting(true)
      const user = await window.omega.auth.login({
        username: username.trim(),
        password
      })
      onLoginSuccess(user)
    } catch (err) {
      setError(err.message || 'Login failed. Please check your credentials.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const openForgotModal = () => {
    setResetTab('owner')
    setResetUsername(username.trim())
    setRecoveryKey('')
    setNewPassword('')
    setConfirmPassword('')
    setResetError('')
    setForgotOpen(true)
  }

  const handleRecoveryReset = async (e) => {
    e.preventDefault()
    setResetError('')

    if (!resetUsername.trim()) {
      setResetError('Please enter the Station Owner username.')
      return
    }
    if (!recoveryKey.trim()) {
      setResetError('Please enter your 26-character Recovery Key.')
      return
    }
    if (newPassword.length < 8) {
      setResetError('New password must be at least 8 characters.')
      return
    }
    if (newPassword !== confirmPassword) {
      setResetError('New passwords do not match.')
      return
    }

    try {
      setIsResetting(true)
      await window.omega.auth.resetPasswordWithRecoveryKey({
        username: resetUsername.trim(),
        recoveryKey: recoveryKey.trim(),
        newPassword
      })
      setUsername(resetUsername.trim())
      setPassword('')
      setError('')
      setSuccessMessage('Password reset successful. Sign in with your new password.')
      setForgotOpen(false)
    } catch (err) {
      setResetError(err.message || 'Failed to reset password. Please check your Recovery Key.')
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#1C3150_0%,#000A31_100%)] p-6">
      <Card className="w-full max-w-[400px] rounded-[18px] border-0 shadow-[0_20px_48px_rgba(0,0,0,0.28)]">
        <CardContent className="px-8 py-9.5">
          <div className="mb-7 text-center">
            <img
              src="/assets/logo/app-symbol.png"
              alt="Omega Engineers"
              className="mx-auto mb-3 h-14 w-auto object-contain"
              onError={(e) => { e.currentTarget.style.display = 'none' }}
            />
            <h2 className="m-0 mb-1 text-[20px] font-extrabold text-foreground">
              OMEGA ENGINEERS
            </h2>
            <div className="text-[11px] font-semibold tracking-[1px] text-muted-foreground">
              SERVICE STATION MANAGEMENT SYSTEM
            </div>
          </div>

          {window.omega?.isBrowserDevMode && (
            <Alert
              variant="success"
              className="mb-4 border-[#A7F3D0] bg-[#ECFDF5] py-2 text-center text-[11px] font-semibold text-[#065F46]"
            >
              Browser Dev Mode Active (Connected to local SQLite)
            </Alert>
          )}

          {successMessage && (
            <Alert
              variant="success"
              className="mb-4.5 flex items-center gap-2 border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
            >
              <CheckCircle2 size={15} className="shrink-0" />
              <span>{successMessage}</span>
            </Alert>
          )}

          {error && (
            <Alert variant="destructive" className="mb-4.5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <Label>Username</Label>
              <Input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                disabled={isSubmitting}
                autoFocus
              />
            </div>

            <div>
              <div className="flex items-center justify-between">
                <Label>Password</Label>
                <button
                  type="button"
                  onClick={openForgotModal}
                  className="mb-1.5 cursor-pointer border-0 bg-transparent p-0 text-[11.5px] font-semibold text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                disabled={isSubmitting}
              />
            </div>

            <Button
              type="submit"
              className="mt-3 h-[42px] w-full"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Authenticating...' : 'Sign In'}
            </Button>
          </form>

          <Separator className="mt-5.5 mb-4 bg-border-subtle" />
          <div className="flex justify-between text-[11px] text-muted-foreground">
            <span>Offline Desktop Edition</span>
            <span>v1.0.0</span>
          </div>
        </CardContent>
      </Card>

      <Dialog open={forgotOpen} onOpenChange={(open) => { if (!isResetting) setForgotOpen(open) }}>
        <DialogContent className="max-w-[470px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <KeyRound size={18} className="text-primary" />
              Reset Password (Offline)
            </DialogTitle>
            <DialogDescription>
              Recover access without an internet connection or email server.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            <Tabs value={resetTab} onValueChange={(v) => { setResetTab(v); setResetError('') }}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="owner">Station Owner</TabsTrigger>
                <TabsTrigger value="staff">Staff Account</TabsTrigger>
              </TabsList>

              <TabsContent value="owner" className="mt-3">
                {resetError && (
                  <Alert variant="destructive" className="mb-3">
                    {resetError}
                  </Alert>
                )}
                <form id="owner-recovery-form" onSubmit={handleRecoveryReset} className="space-y-3">
                  <div>
                    <Label>Owner Username</Label>
                    <Input
                      type="text"
                      value={resetUsername}
                      onChange={(e) => setResetUsername(e.target.value)}
                      placeholder="e.g. admin"
                      disabled={isResetting}
                    />
                  </div>

                  <div>
                    <Label>26-Character Recovery Key</Label>
                    <Input
                      type="text"
                      value={recoveryKey}
                      onChange={(e) => setRecoveryKey(e.target.value)}
                      placeholder="OMEGA-XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX"
                      className="font-mono text-[12px] tracking-wide uppercase"
                      disabled={isResetting}
                    />
                  </div>

                  <div>
                    <Label>New Password (min 8 characters)</Label>
                    <Input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="Enter new password"
                      disabled={isResetting}
                    />
                  </div>

                  <div>
                    <Label>Confirm New Password</Label>
                    <Input
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      disabled={isResetting}
                    />
                  </div>
                </form>
              </TabsContent>

              <TabsContent value="staff" className="mt-3">
                <div className="space-y-3 rounded-[12px] border border-border bg-[#F8FAFC] p-4 text-[13px] leading-relaxed text-foreground">
                  <div className="flex items-start gap-2.5">
                    <ShieldAlert size={18} className="mt-0.5 shrink-0 text-amber-600" />
                    <div>
                      <p className="m-0 font-semibold text-foreground">
                        Contact the Station Owner to Reset
                      </p>
                      <p className="mt-1 mb-0 text-[12px] text-muted-foreground">
                        This system runs 100% offline with no email or SMS server. For security, staff accounts cannot self-reset from the sign-in screen.
                      </p>
                    </div>
                  </div>
                  <Separator className="bg-border-subtle" />
                  <ol className="m-0 list-decimal space-y-1.5 pl-4 text-[12px] text-muted-foreground">
                    <li>Ask the Station Owner (<code>admin_owner</code>) to sign in.</li>
                    <li>Open <strong>Settings → Staff Accounts</strong>.</li>
                    <li>Select your account and set a new password (min 8 characters).</li>
                    <li>Signed-in staff can also change their own password in <strong>Settings</strong>.</li>
                  </ol>
                </div>
              </TabsContent>
            </Tabs>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setForgotOpen(false)}
              disabled={isResetting}
            >
              Close
            </Button>
            {resetTab === 'owner' && (
              <Button
                type="submit"
                form="owner-recovery-form"
                disabled={isResetting}
              >
                {isResetting ? 'Verifying Key...' : 'Reset Password'}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
