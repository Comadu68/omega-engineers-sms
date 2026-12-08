import React from 'react'
import { ShieldAlert, AlertTriangle, ArrowRight, RefreshCw, X, Info } from 'lucide-react'

const ACTION_LABELS = {
  AUTO_BACKUP_NOT_CONFIGURED: 'Configure Auto-Backup',
  AUTO_BACKUP_FAILED: 'Inspect Auto-Backup',
  AUTO_BACKUP_OVERDUE: 'Run Backup Now',
  WEEKLY_EXTERNAL_BACKUP_OVERDUE: 'Back Up to USB Drive',
  RECOVERY_KEY_UNCONFIRMED: 'Save Recovery Key',
  AUDIT_CHAIN_BROKEN: 'Inspect Audit Log'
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
    <div style={{ position: 'relative' }}>
      <button
        type="button"
        onClick={onToggle}
        title="Security & Backup Warnings"
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: '6px',
          background: '#FEE2E2',
          color: '#B91C1C',
          border: '1px solid #FCA5A5',
          borderRadius: '999px',
          padding: '5px 10px',
          fontSize: '12px',
          fontWeight: 700,
          cursor: 'pointer'
        }}
      >
        <ShieldAlert size={14} color="#DC2626" />
        <span>Backup / Security Alert</span>
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            minWidth: '18px',
            height: '18px',
            padding: '0 5px',
            borderRadius: '999px',
            background: '#DC2626',
            color: '#FFFFFF',
            fontSize: '11px',
            fontWeight: 800
          }}
        >
          {criticalCount}
        </span>
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '390px',
            maxWidth: '92vw',
            background: '#FFFFFF',
            border: '1px solid #FCA5A5',
            borderRadius: '12px',
            boxShadow: '0 18px 42px rgba(15, 23, 42, 0.22)',
            zIndex: 1200,
            overflow: 'hidden'
          }}
        >
          <div
            style={{
              background: '#FEF2F2',
              borderBottom: '1px solid #FECACA',
              padding: '10px 14px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '7px', color: '#991B1B', fontWeight: 800, fontSize: '13px' }}>
              <ShieldAlert size={16} color="#DC2626" />
              <span>Security &amp; Backup Warnings ({criticalCount})</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              {onRefresh && (
                <button
                  type="button"
                  onClick={onRefresh}
                  title="Refresh alert status"
                  style={{
                    background: 'none',
                    border: 'none',
                    cursor: 'pointer',
                    color: '#991B1B',
                    padding: '2px',
                    display: 'inline-flex'
                  }}
                >
                  <RefreshCw size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                title="Dismiss"
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#991B1B',
                  padding: '2px',
                  display: 'inline-flex'
                }}
              >
                <X size={15} />
              </button>
            </div>
          </div>

          <div style={{ maxHeight: '340px', overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {alerts.map((alert) => (
              <div
                key={alert.id}
                style={{
                  border: '1px solid #FECACA',
                  background: '#FFFBFB',
                  borderRadius: '8px',
                  padding: '10px 12px'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#B91C1C', fontWeight: 700, fontSize: '12px', marginBottom: '4px' }}>
                  <AlertTriangle size={14} color="#DC2626" />
                  <span>{alert.title}</span>
                </div>
                <p style={{ margin: '0 0 8px 0', fontSize: '12px', color: '#374151', lineHeight: 1.4 }}>
                  {alert.message}
                </p>
                {isAdmin ? (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '11px',
                      padding: '4px 10px'
                    }}
                    onClick={() => {
                      onClose()
                      if (onNavigateToSection) onNavigateToSection(alert.targetSection)
                    }}
                  >
                    <span>{ACTION_LABELS[alert.id] || 'Resolve in Settings'}</span>
                    <ArrowRight size={12} />
                  </button>
                ) : (
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, color: '#991B1B', background: '#FEE2E2', padding: '3px 8px', borderRadius: '6px' }}>
                    <Info size={12} />
                    <span>Please notify your Administrator</span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
