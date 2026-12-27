import React from 'react'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const alertVariants = cva(
  'relative w-full rounded-[10px] border px-3.5 py-2.5 text-[12px] leading-relaxed',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-foreground',
        info: 'border-info/30 bg-info-bg text-[#1E40AF]',
        success: 'border-success/35 bg-success-bg text-success-foreground',
        warning: 'border-warning/40 bg-warning-bg text-warning-foreground',
        destructive: 'border-danger/35 bg-danger-bg text-danger-foreground',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

export function Alert({ className, variant, ...props }) {
  return (
    <div
      role="alert"
      data-slot="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

export function AlertTitle({ className, ...props }) {
  return (
    <div
      data-slot="alert-title"
      className={cn('mb-1 flex items-center gap-1.5 font-bold', className)}
      {...props}
    />
  )
}

export function AlertDescription({ className, ...props }) {
  return (
    <div
      data-slot="alert-description"
      className={cn('text-[12px] leading-relaxed', className)}
      {...props}
    />
  )
}
