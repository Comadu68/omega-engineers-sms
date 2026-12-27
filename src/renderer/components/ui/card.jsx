import React from 'react'
import { cn } from '@/lib/utils'

export function Card({ className, ...props }) {
  return (
    <div
      data-slot="card"
      className={cn(
        'rounded-[14px] border border-border bg-card text-card-foreground shadow-[0_2px_6px_rgba(0,0,0,0.02)]',
        className
      )}
      {...props}
    />
  )
}

export function CardHeader({ className, ...props }) {
  return (
    <div
      data-slot="card-header"
      className={cn(
        'flex items-center justify-between gap-3 border-b border-border-subtle px-5 py-4',
        className
      )}
      {...props}
    />
  )
}

export function CardTitle({ className, ...props }) {
  return (
    <h3
      data-slot="card-title"
      className={cn('m-0 text-[15px] font-bold tracking-tight text-foreground', className)}
      {...props}
    />
  )
}

export function CardDescription({ className, ...props }) {
  return (
    <p
      data-slot="card-description"
      className={cn('m-0 text-xs text-muted-foreground', className)}
      {...props}
    />
  )
}

export function CardContent({ className, ...props }) {
  return (
    <div
      data-slot="card-content"
      className={cn('p-5', className)}
      {...props}
    />
  )
}

export function CardFooter({ className, ...props }) {
  return (
    <div
      data-slot="card-footer"
      className={cn('flex items-center justify-end gap-2 border-t border-border-subtle px-5 py-3.5', className)}
      {...props}
    />
  )
}

const ACCENT_MAP = {
  primary: 'bg-primary',
  success: 'bg-success',
  warning: 'bg-warning',
  danger: 'bg-danger',
  info: 'bg-info',
  purple: 'bg-[#8B5CF6]',
  slate: 'bg-[#556277]',
}

export function KpiCard({
  label,
  value,
  subtext,
  accent = 'primary',
  valueClassName,
  className,
  children,
  onClick,
  ...props
}) {
  const accentBarClass = ACCENT_MAP[accent] || ''
  const customColorStyle = !ACCENT_MAP[accent] && accent ? { backgroundColor: accent } : undefined

  return (
    <div
      data-slot="kpi-card"
      onClick={onClick}
      className={cn(
        'relative flex flex-col overflow-hidden rounded-[14px] border border-border bg-card px-5 py-4 shadow-[0_2px_6px_rgba(0,0,0,0.02)] transition-colors',
        onClick && 'cursor-pointer hover:border-primary/40',
        className
      )}
      {...props}
    >
      <div
        className={cn('absolute inset-x-0 top-0 h-1', accentBarClass)}
        style={customColorStyle}
      />
      <div className="mb-2 text-[12px] font-semibold uppercase tracking-[0.5px] text-muted-foreground">
        {label}
      </div>
      <div className={cn('text-[26px] font-bold leading-[1.1] text-foreground', valueClassName)}>
        {value}
      </div>
      {subtext && (
        <div className="mt-1.5 text-[11px] text-muted-foreground">
          {subtext}
        </div>
      )}
      {children}
    </div>
  )
}
