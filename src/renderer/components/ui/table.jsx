import React from 'react'
import { cn } from '@/lib/utils'

export function TableContainer({ className, ...props }) {
  return (
    <div
      data-slot="table-container"
      className={cn(
        'w-full overflow-x-auto rounded-[14px] border border-border bg-card',
        className
      )}
      {...props}
    />
  )
}

export function Table({ className, ...props }) {
  return (
    <table
      data-slot="table"
      className={cn('w-full border-collapse text-left text-[13px]', className)}
      {...props}
    />
  )
}

export function TableHeader({ className, ...props }) {
  return (
    <thead
      data-slot="table-header"
      className={cn('bg-[#F9FAFD]', className)}
      {...props}
    />
  )
}

export function TableBody({ className, ...props }) {
  return (
    <tbody
      data-slot="table-body"
      className={cn('[&_tr:last-child_td]:border-b-0', className)}
      {...props}
    />
  )
}

export function TableFooter({ className, ...props }) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn('border-t border-border bg-[#F9FAFD] font-semibold', className)}
      {...props}
    />
  )
}

export function TableRow({ className, ...props }) {
  return (
    <tr
      data-slot="table-row"
      className={cn('transition-colors hover:bg-[#FAFBFD]', className)}
      {...props}
    />
  )
}

export function TableHead({ className, ...props }) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        'border-b border-border bg-[#F9FAFD] px-3 py-2.5 text-[11px] font-semibold uppercase tracking-[0.4px] whitespace-nowrap text-muted-foreground',
        className
      )}
      {...props}
    />
  )
}

export function TableCell({ className, ...props }) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        'border-b border-border-subtle px-3 py-2.5 align-middle text-foreground',
        className
      )}
      {...props}
    />
  )
}

export function TableCaption({ className, ...props }) {
  return (
    <caption
      data-slot="table-caption"
      className={cn('mt-3 text-xs text-muted-foreground', className)}
      {...props}
    />
  )
}
