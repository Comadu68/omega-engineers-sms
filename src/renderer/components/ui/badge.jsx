import React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-[0.2px] whitespace-nowrap transition-colors',
  {
    variants: {
      variant: {
        default: 'border-primary/30 bg-accent text-primary',
        secondary: 'border-border bg-muted text-foreground',
        outline: 'border-border bg-card text-foreground',
        success: 'border-success/30 bg-success-bg text-success-foreground',
        warning: 'border-warning/30 bg-warning-bg text-warning-foreground',
        destructive: 'border-danger/30 bg-danger-bg text-danger-foreground',
        'destructive-solid': 'border-[#A61E1E] bg-[#C92A2A] text-white',
        info: 'border-info/30 bg-info-bg text-[#1D4ED8]',
        muted: 'border-[#D5DDE8] bg-[#F1F4F9] text-[#556277]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export function UiBadge({ className, variant, ...props }) {
  return (
    <span
      data-slot="badge"
      className={cn(badgeVariants({ variant }), className)}
      {...props}
    />
  )
}

export { badgeVariants }
