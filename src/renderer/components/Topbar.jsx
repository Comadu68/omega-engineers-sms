import React from 'react'
import { Calendar, Plus, Lock } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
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
    <header className="flex h-16 shrink-0 items-center justify-between border-b border-border bg-card px-8 no-print">
      <div className="flex items-center gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="m-0 truncate text-[18px] font-bold text-foreground">{title}</h1>
          {subtitle && (
            <div className="truncate text-[12px] text-muted-foreground">{subtitle}</div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-3.5">
        <BackupAlertsPopover
          alertsData={backupAlerts}
          isAdmin={isAdmin}
          open={alertsOpen}
          onToggle={onToggleAlerts}
          onClose={onCloseAlerts}
          onNavigateToSection={onNavigateToSecuritySection}
          onRefresh={onRefreshAlerts}
        />

        <div className="inline-flex items-center gap-1.5 rounded-[6px] border border-border bg-background px-3 py-1.5 text-[12px] text-muted-foreground">
          <Calendar size={14} />
          <span>{today}</span>
        </div>

        {onQuickAction && (
          <div className="flex items-center gap-2">
            {canAccessModule(userRole, 'jobcards') && activeTab !== 'jobcards' && (
              <Button
                size="sm"
                onClick={() => onQuickAction('new_job')}
              >
                <Plus size={14} />
                <span>New Job Card</span>
              </Button>
            )}
            {canAccessModule(userRole, 'appointments') && activeTab !== 'appointments' && (
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onQuickAction('new_appointment')}
              >
                <Plus size={14} />
                <span>New Appointment</span>
              </Button>
            )}
          </div>
        )}

        {onLockScreen && currentUser && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                size="sm"
                variant="secondary"
                onClick={onLockScreen}
              >
                <Lock size={13} />
                <span>Lock</span>
              </Button>
            </TooltipTrigger>
            <TooltipContent>Lock Terminal Screen</TooltipContent>
          </Tooltip>
        )}
      </div>
    </header>
  )
}
