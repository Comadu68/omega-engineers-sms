import React from 'react'
import { ShieldAlert, AlertTriangle, ArrowRight, RefreshCw, X, Info } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Button } from '@/components/ui/button'

const ACTION_LABELS = {
  AUTO_BACKUP_NOT_CONFIGURED: 'Set Folder',
  AUTO_BACKUP_FAILED: 'Fix Backup',
  AUTO_BACKUP_OVERDUE: 'Back Up Now',
  WEEKLY_EXTERNAL_BACKUP_OVERDUE: 'Back Up to USB',
  RECOVERY_KEY_UNCONFIRMED: 'Save Key',
  AUDIT_CHAIN_BROKEN: 'View Log'
}

export const BackupAlertsPopover = ({
  alertsData,
  isAdmin,
  open,
  onToggle,
  onClose,
  onNavigateToSection,
  onRefresh
}) => {
  const alerts = alertsData?.alerts || []
  const criticalCount = alertsData?.criticalCount || alerts.length

  if (!criticalCount) return null

  return (
    <Popover
      open={Boolean(open)}
      onOpenChange={(nextOpen) => {
        if (nextOpen !== Boolean(open)) {
          if (nextOpen && onToggle) onToggle()
          else if (!nextOpen && onClose) onClose()
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          title="Security & Backup Warnings"
          className="inline-flex items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-[#FEE2E2] px-2.5 py-1 text-[12px] font-bold text-[#B91C1C] transition-colors hover:bg-[#FECACA]/70 outline-none focus-visible:ring-2 focus-visible:ring-danger/40"
        >
          <ShieldAlert size={14} className="text-[#DC2626]" />
          <span>Backup Warnings</span>
          <span className="inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#DC2626] px-1.5 text-[11px] font-extrabold text-white">
            {criticalCount}
          </span>
        </button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[390px] max-w-[92vw] overflow-hidden border-[#FCA5A5] p-0"
      >
        <div className="flex items-center justify-between border-b border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5">
          <div className="flex items-center gap-1.5 text-[13px] font-extrabold text-[#991B1B]">
            <ShieldAlert size={16} className="text-[#DC2626]" />
            <span>Warnings ({criticalCount})</span>
          </div>
          <div className="flex items-center gap-1">
            {onRefresh && (
              <button
                type="button"
                onClick={onRefresh}
                title="Refresh alert status"
                className="inline-flex rounded p-1 text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
              >
                <RefreshCw size={13} />
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              title="Dismiss"
              className="inline-flex rounded p-1 text-[#991B1B] transition-colors hover:bg-[#FEE2E2]"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        <div className="flex max-h-[340px] flex-col gap-2 overflow-y-auto p-2.5">
          {alerts.map((alert) => (
            <div
              key={alert.id}
              className="rounded-[8px] border border-[#FECACA] bg-[#FFFBFB] px-3 py-2.5"
            >
              <div className="mb-1 flex items-center gap-1.5 text-[12px] font-bold text-[#B91C1C]">
                <AlertTriangle size={14} className="shrink-0 text-[#DC2626]" />
                <span>{alert.title}</span>
              </div>
              <p className="m-0 mb-2 text-[12px] leading-[1.4] text-[#374151]">
                {alert.message}
              </p>
              {isAdmin ? (
                <Button
                  size="xs"
                  variant="destructive"
                  onClick={() => {
                    onClose()
                    if (onNavigateToSection) onNavigateToSection(alert.targetSection)
                  }}
                >
                  <span>{ACTION_LABELS[alert.id] || 'Resolve in Settings'}</span>
                  <ArrowRight size={12} />
                </Button>
              ) : (
                <div className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#FEE2E2] px-2 py-0.5 text-[11px] font-semibold text-[#991B1B]">
                  <Info size={12} />
                  <span>Tell your Administrator</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}
