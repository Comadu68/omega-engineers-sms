import React from 'react'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

const SIZE_MAP = {
  sm: 'max-w-[460px]',
  md: 'max-w-[620px]',
  lg: 'max-w-[860px]',
  xl: 'max-w-[1040px]',
}

export const Modal = ({ isOpen, title, onClose, children, footer, size = 'md', autoFocusContent = true }) => {
  return (
    <Dialog
      open={Boolean(isOpen)}
      onOpenChange={(open) => {
        if (!open && onClose) onClose()
      }}
    >
      <DialogContent
        showCloseButton={Boolean(onClose)}
        className={cn(SIZE_MAP[size] || SIZE_MAP.md)}
        onOpenAutoFocus={(e) => {
          if (!autoFocusContent) e.preventDefault()
        }}
        onInteractOutside={(e) => {
          if (!onClose) e.preventDefault()
        }}
        onEscapeKeyDown={(e) => {
          if (!onClose) e.preventDefault()
        }}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <DialogBody>{children}</DialogBody>
        {footer && <DialogFooter>{footer}</DialogFooter>}
      </DialogContent>
    </Dialog>
  )
}
