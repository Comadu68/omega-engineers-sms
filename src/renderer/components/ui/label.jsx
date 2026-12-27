import React from 'react'
import { Label as LabelPrimitive } from 'radix-ui'
import { cn } from '@/lib/utils'

export function Label({ className, required, children, ...props }) {
  return (
    <LabelPrimitive.Root
      data-slot="label"
      className={cn(
        'mb-1.5 block text-[12px] font-semibold text-foreground select-none peer-disabled:cursor-not-allowed peer-disabled:opacity-60',
        className
      )}
      {...props}
    >
      {children}
      {required && <span className="ml-0.5 text-danger">*</span>}
    </LabelPrimitive.Root>
  )
}
