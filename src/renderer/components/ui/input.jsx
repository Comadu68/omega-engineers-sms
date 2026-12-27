import React from 'react'
import { Search } from 'lucide-react'
import { cn } from '@/lib/utils'

export const Input = React.forwardRef(function Input(
  { className, type = 'text', onClick, ...props },
  ref
) {
  const handleClick = (e) => {
    if (type === 'date') {
      try {
        e.currentTarget.showPicker?.()
      } catch (_) {}
    }
    if (onClick) onClick(e)
  }

  return (
    <input
      ref={ref}
      type={type}
      data-slot="input"
      onClick={handleClick}
      className={cn(
        'block h-9.5 w-full rounded-[10px] border-[1.5px] border-input bg-card px-3 py-2 text-[13px] text-foreground transition-[border-color,box-shadow] outline-none placeholder:text-text-light focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-accent disabled:cursor-not-allowed disabled:bg-muted/50 disabled:opacity-60',
        type === 'date' && 'cursor-pointer',
        className
      )}
      {...props}
    />
  )
})

export const SearchInput = React.forwardRef(function SearchInput(
  { className, containerClassName, ...props },
  ref
) {
  return (
    <div className={cn('relative flex-1 max-w-[320px]', containerClassName)}>
      <Search
        size={14}
        className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-text-light"
      />
      <Input
        ref={ref}
        type="text"
        className={cn('h-9.5 border border-border pl-9 pr-3.5 focus-visible:ring-2', className)}
        {...props}
      />
    </div>
  )
})
