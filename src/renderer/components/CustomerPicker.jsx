import React, { useEffect, useRef, useState } from 'react'
import { Search, X } from 'lucide-react'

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

  // Hydrate 5 most recently used customers from localStorage via customers.get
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

  // Debounced server search (250ms, limit 20)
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

  // Close dropdown on outside click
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
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '8px 12px',
          border: '1px solid var(--primary)',
          background: '#F5F7FF',
          borderRadius: 'var(--radius-sm)',
          fontSize: '13px'
        }}
      >
        <div>
          <strong>{selectedCustomer.fullName}</strong>
          <span style={{ color: 'var(--text-muted)', marginLeft: '6px' }}>
            — {selectedCustomer.phone}
            {typeof selectedCustomer.vehicleCount === 'number'
              ? ` — ${selectedCustomer.vehicleCount} ${selectedCustomer.vehicleCount === 1 ? 'vehicle' : 'vehicles'}`
              : ''}
          </span>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ padding: '2px 8px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
          onClick={() => {
            onSelect(null)
            setIsOpen(true)
            setTimeout(() => effectiveInputRef.current?.focus(), 20)
          }}
        >
          <X size={12} />
          <span>Change</span>
        </button>
      </div>
    )
  }

  return (
    <div ref={containerRef} style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <Search
          size={14}
          style={{
            position: 'absolute',
            left: '10px',
            top: '50%',
            transform: 'translateY(-50%)',
            color: 'var(--text-muted)',
            pointerEvents: 'none'
          }}
        />
        <input
          ref={effectiveInputRef}
          type="text"
          className="form-input"
          style={{ paddingLeft: '32px' }}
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
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 'calc(100% + 4px)',
            zIndex: 50,
            background: '#FFFFFF',
            border: '1px solid var(--border-color)',
            borderRadius: 'var(--radius-md)',
            boxShadow: '0 8px 24px rgba(15, 23, 42, 0.14)',
            maxHeight: '240px',
            overflowY: 'auto'
          }}
        >
          {loading ? (
            <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
              Searching customers...
            </div>
          ) : rows.length === 0 ? (
            <div style={{ padding: '10px 12px', fontSize: '12px', color: 'var(--text-muted)' }}>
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
                style={{
                  padding: '8px 12px',
                  cursor: 'pointer',
                  fontSize: '13px',
                  background: idx === highlightIdx ? '#EEF2FF' : '#FFFFFF',
                  borderBottom: '1px solid #F1F5F9',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <span>
                  <strong>{c.fullName}</strong>{' '}
                  <span style={{ color: 'var(--text-muted)' }}>
                    — {c.phone} — {c.vehicleCount || 0} {c.vehicleCount === 1 ? 'vehicle' : 'vehicles'}
                  </span>
                </span>
                {c.isRecent && (
                  <span style={{ fontSize: '10px', fontWeight: 700, color: 'var(--primary)', background: '#E0E7FF', padding: '1px 6px', borderRadius: '4px' }}>
                    Recent
                  </span>
                )}
              </div>
            ))
          )}
          <div
            style={{
              padding: '6px 12px',
              fontSize: '11px',
              color: 'var(--text-muted)',
              background: '#F8FAFC',
              borderTop: '1px solid var(--border-color)'
            }}
          >
            Type a name, phone or registration • ↑↓ move, Enter select
          </div>
        </div>
      )}
    </div>
  )
}
