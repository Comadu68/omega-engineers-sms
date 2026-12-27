import React from 'react'
import { UiBadge } from '@/components/ui/badge'

const STATUS_VARIANT_MAP = {
  pending: 'warning',
  scheduled: 'default',
  in_progress: 'default',
  completed: 'success',
  paid: 'success',
  available: 'success',
  in_stock: 'success',
  active: 'success',
  cancelled: 'destructive',
  void: 'destructive',
  full: 'destructive',
  low_stock: 'destructive',
  no_show: 'destructive',
  out_of_stock: 'destructive-solid',
  partially_paid: 'warning',
  busy: 'warning',
  limited: 'warning',
  off_duty: 'muted',
  unpaid: 'muted',
  inactive: 'muted',
}

export const Badge = ({ status, text = null, className }) => {
  const normalized = status ? String(status).toLowerCase().replace(/\s+/g, '_') : 'unknown'
  const displayText = text || (status ? String(status).replace(/_/g, ' ') : '—')
  const variant = STATUS_VARIANT_MAP[normalized] || 'muted'

  return (
    <UiBadge variant={variant} className={className ? `capitalize ${className}` : 'capitalize'}>
      {displayText}
    </UiBadge>
  )
}
