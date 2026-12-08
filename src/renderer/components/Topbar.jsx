import React from 'react'
import { Calendar, Plus, Lock } from 'lucide-react'
import { canAccessModule } from '../utils/permissions'
import { BackupAlertsPopover } from './BackupAlertsPopover'

export const Topbar = ({
  title,
  subtitle,
  onQuickAction,
  currentUser,
  activeTab = '',
  backupAlerts = null,
  alertsOpen = false,
  onToggleAlerts,
  onCloseAlerts,
  onNavigateToSecuritySection,
  onRefreshAlerts,
  onLockScreen
}) => {
  const today = new Date().toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  })

  const userRole = currentUser?.role || ''
  const isAdmin = userRole === 'admin_owner'

  return (
    <header className="topbar">
      <div className="topbar-left">
        <div>
          <h1 className="topbar-title">{title}</h1>
          {subtitle && <div className="topbar-subtitle">{subtitle}</div>}
        </div>
      </div>
      <div className="topbar-right">
        <BackupAlertsPopover
          alertsData={backupAlerts}
          isAdmin={isAdmin}
          open={alertsOpen}
          onToggle={onToggleAlerts}
          onClose={onCloseAlerts}
          onNavigateToSection={onNavigateToSecuritySection}
          onRefresh={onRefreshAlerts}
        />

        <div className="topbar-date" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <Calendar size={14} />
          <span>{today}</span>
        </div>

        {onQuickAction && (
          <div style={{ display: 'flex', gap: '8px' }}>
            {canAccessModule(userRole, 'jobcards') && activeTab !== 'jobcards' && (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => onQuickAction('new_job')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} />
                <span>New Job Card</span>
              </button>
            )}
            {canAccessModule(userRole, 'appointments') && activeTab !== 'appointments' && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onQuickAction('new_appointment')}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              >
                <Plus size={14} />
                <span>New Appointment</span>
              </button>
            )}
          </div>
        )}

        {onLockScreen && currentUser && (
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onLockScreen}
            title="Lock Terminal Screen"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          >
            <Lock size={13} />
            <span>Lock</span>
          </button>
        )}
      </div>
    </header>
  )
}
