import React from 'react'
import { Toaster as Sonner } from 'sonner'

export function Toaster(props) {
  return (
    <Sonner
      theme="light"
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        classNames: {
          toast:
            'font-sans rounded-[12px] border border-border bg-card text-foreground shadow-[0_12px_30px_rgba(15,23,42,0.14)] text-[13px]',
          title: 'font-semibold text-[13px]',
          description: 'text-[12px] text-muted-foreground',
        },
      }}
      {...props}
    />
  )
}
