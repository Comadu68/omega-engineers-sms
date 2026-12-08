import React, { useState } from 'react'
import { Lock, ArrowRight, LogOut } from 'lucide-react'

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
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        background: 'rgba(15, 23, 42, 0.88)',
        backdropFilter: 'blur(8px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px'
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '400px',
          background: '#FFFFFF',
          borderRadius: '16px',
          boxShadow: '0 24px 56px rgba(0, 0, 0, 0.4)',
          padding: '32px 28px'
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '20px' }}>
          <div
            style={{
              width: '54px',
              height: '54px',
              borderRadius: '14px',
              background: 'var(--primary)',
              color: '#FFFFFF',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '12px'
            }}
          >
            <Lock size={26} color="#FFFFFF" />
          </div>
          <h2 style={{ margin: '0 0 4px 0', fontSize: '20px', color: 'var(--text-main)' }}>
            Terminal Locked
          </h2>
          <p style={{ margin: 0, fontSize: '12px', color: 'var(--text-muted)' }}>
            Session locked for security. Verify your password to resume work.
          </p>
        </div>

        <div
          style={{
            background: 'var(--bg-main)',
            border: '1px solid var(--border-color)',
            borderRadius: '10px',
            padding: '10px 14px',
            marginBottom: '16px',
            textAlign: 'center'
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '14px', color: 'var(--text-main)' }}>
            {user.displayName}
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'capitalize', marginTop: '2px' }}>
            {user.username} • {user.role ? user.role.replace(/_/g, ' ') : ''}
          </div>
        </div>

        {error && (
          <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', borderRadius: '8px', padding: '10px 12px', fontSize: '12px', marginBottom: '14px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleUnlock}>
          <div className="form-group">
            <label className="form-label">Password</label>
            <input
              type="password"
              className="form-input"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password to unlock"
              disabled={submitting}
              autoFocus
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            style={{ width: '100%', height: '40px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
            disabled={submitting}
          >
            <span>{submitting ? 'Unlocking...' : 'Unlock Session'}</span>
            {!submitting && <ArrowRight size={15} />}
          </button>
        </form>

        <div style={{ marginTop: '14px', textAlign: 'center' }}>
          <button
            type="button"
            onClick={onLogout}
            disabled={submitting}
            style={{
              background: 'none',
              border: 'none',
              color: 'var(--text-muted)',
              fontSize: '12px',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}
          >
            <LogOut size={13} />
            <span>Sign Out / Switch User</span>
          </button>
        </div>
      </div>
    </div>
  )
}
