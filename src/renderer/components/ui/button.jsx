import React from 'react'
import { Slot } from 'radix-ui'
import { cva } from 'class-variance-authority'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[10px] text-[13px] font-semibold transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/40 focus-visible:ring-offset-1 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-xs hover:bg-primary-hover',
        secondary: 'border border-border bg-card text-foreground hover:bg-background',
        outline: 'border border-border bg-card text-foreground hover:bg-background',
        success: 'bg-success text-white shadow-xs hover:bg-[#25965E]',
        warning: 'bg-warning text-white shadow-xs hover:bg-[#D98E26]',
        destructive: 'bg-destructive text-destructive-foreground shadow-xs hover:bg-[#C43B3B]',
        ghost: 'text-foreground hover:bg-muted',
        link: 'text-primary underline-offset-4 hover:underline',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-7.5 rounded-[6px] px-2.5 text-[12px] gap-1.5',
        xs: 'h-6.5 rounded-[6px] px-2 text-[11px] gap-1',
        lg: 'h-10.5 rounded-[10px] px-5 text-[13px]',
        icon: 'h-8 w-8 rounded-[8px]',
        'icon-sm': 'h-7 w-7 rounded-[6px]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
)

export function Button({
  className,
  variant,
  size,
  asChild = false,
  type = 'button',
  ...props
}) {
  const Comp = asChild ? Slot.Root : 'button'
  return (
    <Comp
      data-slot="button"
      type={asChild ? undefined : type}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { buttonVariants }
