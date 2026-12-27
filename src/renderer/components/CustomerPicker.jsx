import React, { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

const RECENT_CUSTOMERS_KEY = 'omega.recentCustomers'

export const getRecentCustomerIds = () => {
  try {
    const raw = localStorage.getItem(RECENT_CUSTOMERS_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed)
      ? parsed.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 0).slice(0, 5)
      : []
  } catch (_) {
    return []
  }
}

export const recordRecentCustomer = (customerId) => {
  const numId = Number(customerId)
  if (!Number.isInteger(numId) || numId <= 0) return
  try {
    const prev = getRecentCustomerIds().filter((id) => id !== numId)
    const next = [numId, ...prev].slice(0, 5)
    localStorage.setItem(RECENT_CUSTOMERS_KEY, JSON.stringify(next))
  } catch (_) {}
}

/**
 * Searchable customer picker with 250ms debounced backend query (limit 20)
 * and 5 pinned recent customers from localStorage.
 */
export const CustomerPicker = ({
  selectedCustomer = null,
  onSelect,
  autoFocus = true,
  inputRef = null
}) => {
  const [query, setQuery] = useState('')
  const [isOpen, setIsOpen] = useState(false)
  const [rows, setRows] = useState([])
  const [recentRows, setRecentRows] = useState([])
  const [highlightIdx, setHighlightIdx] = useState(0)
  const [loading, setLoading] = useState(false)
  const localInputRef = useRef(null)
  const containerRef = useRef(null)
  const effectiveInputRef = inputRef || localInputRef

  useEffect(() => {
    let active = true
    const loadRecent = async () => {
      const ids = getRecentCustomerIds()
      if (!ids.length) {
        setRecentRows([])
        return
      }
      const hydrated = await Promise.all(
        ids.map(async (id) => {
          try {
            const c = await window.omega.customers.get(id)
            if (!c) return null
            return {
              id: c.id,
              fullName: c.fullName,
              phone: c.phone,
              vehicleCount: Array.isArray(c.vehicles) ? c.vehicles.length : 0,
              isRecent: true
            }
          } catch (_) {
            return null
          }
        })
      )
      if (active) {
        setRecentRows(hydrated.filter(Boolean))
      }
    }
    loadRecent()
    return () => { active = false }
  }, [selectedCustomer?.id])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        setLoading(true)
        const trimmed = query.trim()
        const list = await window.omega.customers.list({ search: trimmed, limit: 20 })
        if (!active) return
        if (!trimmed && recentRows.length > 0) {
          const recentIds = new Set(recentRows.map((r) => r.id))
          const rest = (list || []).filter((c) => !recentIds.has(c.id))
          setRows([...recentRows, ...rest])
        } else {
          setRows(list || [])
        }
        setHighlightIdx(0)
      } catch (err) {
        console.error('Customer search failed:', err)
      } finally {
        if (active) setLoading(false)
      }
    }, 250)

    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [query, isOpen, recentRows])

  useEffect(() => {
    const onDocClick = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const pickCustomer = (c) => {
    recordRecentCustomer(c.id)
    setQuery('')
    setIsOpen(false)
    onSelect(c)
  }

  const handleKeyDown = (e) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true)
      return
    }
    if (!isOpen) return

    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlightIdx((i) => (rows.length ? (i + 1) % rows.length : 0))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlightIdx((i) => (rows.length ? (i - 1 + rows.length) % rows.length : 0))
    } else if (e.key === 'Enter' && rows.length > 0) {
      e.preventDefault()
      e.stopPropagation()
      const chosen = rows[highlightIdx] || rows[0]
      if (chosen) pickCustomer(chosen)
    } else if (e.key === 'Escape') {
      e.stopPropagation()
      setIsOpen(false)
    }
  }

  if (selectedCustomer) {
    return (
      <div className="flex items-center justify-between rounded-[8px] border border-primary bg-[#F5F7FF] px-3 py-2 text-[13px]">
        <div className="min-w-0 truncate">
          <strong className="font-semibold text-foreground">{selectedCustomer.fullName}</strong>
          <span className="ml-1.5 text-muted-foreground">
            — {selectedCustomer.phone}
            {typeof selectedCustomer.vehicleCount === 'number'
              ? ` — ${selectedCustomer.vehicleCount} ${selectedCustomer.vehicleCount === 1 ? 'vehicle' : 'vehicles'}`
              : ''}
          </span>
        </div>
        <Button
          size="xs"
          variant="secondary"
          className="ml-2 shrink-0"
          onClick={() => {
            onSelect(null)
            setIsOpen(true)
            setTimeout(() => effectiveInputRef.current?.focus(), 20)
          }}
        >
          <X size={12} />
          <span>Change</span>
        </Button>
      </div>
    )
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search
          size={14}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          ref={effectiveInputRef}
          type="text"
          className="pl-8"
          value={query}
          autoFocus={autoFocus}
          placeholder="Search customer by name, phone, or plate no..."
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value)
            setIsOpen(true)
          }}
          onKeyDown={handleKeyDown}
        />
      </div>

      {isOpen && (
        <div className="absolute inset-x-0 top-[calc(100%+4px)] z-[65] max-h-[240px] overflow-y-auto rounded-[10px] border border-border bg-card shadow-[0_8px_24px_rgba(15,23,42,0.14)]">
          {loading ? (
            <div className="px-3 py-2.5 text-[12px] text-muted-foreground">
              Searching customers...
            </div>
          ) : rows.length === 0 ? (
            <div className="px-3 py-2.5 text-[12px] text-muted-foreground">
              No matching customers found. Click &quot;+ New&quot; above to add.
            </div>
          ) : (
            rows.map((c, idx) => (
              <div
                key={c.id}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pickCustomer(c)
                }}
                onMouseEnter={() => setHighlightIdx(idx)}
                className={cn(
                  'flex cursor-pointer items-center justify-between border-b border-border-subtle px-3 py-2 text-[13px] transition-colors',
                  idx === highlightIdx ? 'bg-accent' : 'bg-card'
                )}
              >
                <span className="min-w-0 truncate">
                  <strong className="font-semibold text-foreground">{c.fullName}</strong>{' '}
                  <span className="text-muted-foreground">
                    — {c.phone} — {c.vehicleCount || 0} {c.vehicleCount === 1 ? 'vehicle' : 'vehicles'}
                  </span>
                </span>
                {c.isRecent && (
                  <span className="ml-2 shrink-0 rounded bg-[#E0E7FF] px-1.5 py-0.5 text-[10px] font-bold text-primary">
                    Recent
                  </span>
                )}
              </div>
            ))
          )}
          <div className="border-t border-border bg-[#F8FAFC] px-3 py-1.5 text-[11px] text-muted-foreground">
            Type a name, phone or registration • ↑↓ move, Enter select
          </div>
        </div>
      )}
    </div>
  )
}
