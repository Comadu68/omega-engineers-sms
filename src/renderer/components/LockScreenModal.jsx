import React, { useState } from 'react'
import { Lock, ArrowRight, LogOut } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'

export const LockScreenModal = ({ user, onUnlocked, onLogout }) => {
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!user) return null

  const handleUnlock = async (e) => {
    e.preventDefault()
    setError('')
    if (!password) {
      setError('Enter your password to unlock.')
      return
    }
    try {
      setSubmitting(true)
      const res = await window.omega.auth.unlockSession(password)
      setPassword('')
      if (onUnlocked) onUnlocked(res?.user || user)
    } catch (err) {
      setError(err?.message || 'Incorrect password.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-[#0F172A]/88 p-6 backdrop-blur-md">
      <Card className="w-full max-w-[400px] rounded-[16px] border-0 shadow-[0_24px_56px_rgba(0,0,0,0.4)]">
        <CardContent className="px-7 py-8">
          <div className="mb-5 text-center">
            <div className="mb-3 inline-flex h-[54px] w-[54px] items-center justify-center rounded-[14px] bg-primary text-white">
              <Lock size={26} />
            </div>
            <h2 className="m-0 mb-1 text-[20px] font-bold text-foreground">Screen Locked</h2>
            <p className="m-0 text-[12px] text-muted-foreground">
              Enter your password to unlock and continue.
            </p>
          </div>

          <div className="mb-4 rounded-[10px] border border-border bg-background px-3.5 py-2.5 text-center">
            <div className="text-[14px] font-bold text-foreground">{user.displayName}</div>
            <div className="mt-0.5 text-[11px] capitalize text-muted-foreground">
              {user.username} • {user.role ? user.role.replace(/_/g, ' ') : ''}
            </div>
          </div>

          {error && (
            <Alert variant="destructive" className="mb-3.5">
              {error}
            </Alert>
          )}

          <form onSubmit={handleUnlock} className="space-y-4">
            <div>
              <Label>Password</Label>
              <Input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to unlock"
                disabled={submitting}
                autoFocus
              />
            </div>

            <Button type="submit" className="h-10 w-full" disabled={submitting}>
              <span>{submitting ? 'Unlocking...' : 'Unlock Session'}</span>
              {!submitting && <ArrowRight size={15} />}
            </Button>
          </form>

          <div className="mt-3.5 text-center">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onLogout}
              disabled={submitting}
              className="text-muted-foreground hover:text-foreground"
            >
              <LogOut size={13} />
              <span>Sign Out / Switch User</span>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
