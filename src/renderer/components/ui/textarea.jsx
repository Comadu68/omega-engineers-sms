import React from 'react'
import { cn } from '@/lib/utils'

export const Textarea = React.forwardRef(function Textarea(
  { className, ...props },
  ref
) {
  return (
    <textarea
      ref={ref}
      data-slot="textarea"
      className={cn(
        'flex min-h-[76px] w-full rounded-[10px] border-[1.5px] border-input bg-card px-3 py-2 text-[13px] text-foreground transition-[border-color,box-shadow] outline-none placeholder:text-text-light focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-accent disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60',
        className
      )}
      {...props}
    />
  )
})
