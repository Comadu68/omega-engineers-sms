import React from 'react'
import { cn } from '@/lib/utils'

export function FilterChip({
  active = false,
  danger = false,
  count,
  className,
  children,
  ...props
}) {
  return (
    <button
      type="button"
      data-slot="filter-chip"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[12px] font-medium transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
        !danger && !active && 'border-border bg-card text-muted-foreground hover:border-muted-foreground hover:text-foreground',
        !danger && active && 'border-sidebar-active bg-sidebar-active font-semibold text-white',
        danger && !active && 'border-danger/50 bg-[#FFF5F5] font-bold text-danger-foreground hover:border-danger hover:bg-danger-bg',
        danger && active && 'border-danger bg-danger font-bold text-white',
        className
      )}
      {...props}
    >
      {children}
      {count !== undefined && count !== null && (
        <span
          className={cn(
            'rounded-full px-1.5 py-0.5 text-[11px] leading-none',
            active ? 'bg-white/25 text-white' : 'bg-black/8 text-inherit'
          )}
        >
          {count}
        </span>
      )}
    </button>
  )
}
