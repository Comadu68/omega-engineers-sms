import React, { useEffect, useState } from 'react'
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Printer,
  CreditCard,
  Ban,
  Info,
  Copy,
  Plus,
  Trash2,
  RotateCcw
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { InvoicePrintView } from './InvoicePrintView'
import { canPerformAction } from '../utils/actionPermissions'

const LAST_METHOD_KEY = 'omega.lastPaymentMethod'
const LAST_INVOICE_KEY = 'omega.lastInvoiceId'

const PAYMENT_METHODS = [
  { key: '1', label: 'Cash', short: '1 Cash' },
  { key: '2', label: 'Credit / Debit Card', short: '2 Card' },
  { key: '3', label: 'Bank Transfer', short: '3 Transfer' },
  { key: '4', label: 'Cheque', short: '4 Cheque' }
]

const roundMoney = (v) => Math.round((Number(v) || 0) * 100) / 100

const getStoredMethod = () => {
  try {
    const saved = localStorage.getItem(LAST_METHOD_KEY)
    if (saved && PAYMENT_METHODS.some((m) => m.label === saved)) return saved
  } catch (_) {}
  return 'Cash'
}

const getStoredLastInvoiceId = () => {
  try {
    const raw = localStorage.getItem(LAST_INVOICE_KEY)
    const id = Number(raw)
    return Number.isInteger(id) && id > 0 ? id : null
  } catch (_) {
    return null
  }
}

const getDaysSinceIssued = (issuedAt) => {
  if (!issuedAt) return 0
  const issuedMs = new Date(issuedAt).getTime()
  if (Number.isNaN(issuedMs)) return 0
  return Math.max(0, Math.floor((Date.now() - issuedMs) / 86400000))
}

export const Invoices = ({ initialSelectedInvoiceId = null, onSelectInvoiceId = null, currentUser = null }) => {
  const [activeUser, setActiveUser] = useState(currentUser)
  const [internalSelectedInvoiceId, setInternalSelectedInvoiceId] = useState(initialSelectedInvoiceId)
  const selectedInvoiceId = onSelectInvoiceId ? initialSelectedInvoiceId : internalSelectedInvoiceId
  const setSelectedInvoiceId = (id) => {
    if (id) {
      try { localStorage.setItem(LAST_INVOICE_KEY, String(id)) } catch (_) {}
      setLastPrintedInvoiceId(Number(id))
    }
    if (onSelectInvoiceId) {
      onSelectInvoiceId(id)
    } else {
      setInternalSelectedInvoiceId(id)
    }
  }

  const [invoices, setInvoices] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('all') // 'all', 'dues', 'paid', 'partially_paid', 'unpaid', 'void'
  const [lastPrintedInvoiceId, setLastPrintedInvoiceId] = useState(getStoredLastInvoiceId)
  const [toast, setToast] = useState(null)

  // Quick payment pad modal (supports 1 or 2 split tenders)
  const [paymentInvoice, setPaymentInvoice] = useState(null)
  const [paymentHistory, setPaymentHistory] = useState([])
  const [tenders, setTenders] = useState([{ amount: '', method: getStoredMethod(), referenceNo: '' }])
  const [activeTenderIdx, setActiveTenderIdx] = useState(0)
  const [cashReceived, setCashReceived] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Void invoice modal
  const [voidTarget, setVoidTarget] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')

  const showToast = (message, actions = []) => {
    setToast({ message, actions })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 6000)
  }

  useEffect(() => {
    if (currentUser) {
      setActiveUser(currentUser)
    } else if (!activeUser && window.omega?.auth?.getCurrentUser) {
      window.omega.auth.getCurrentUser().then(setActiveUser).catch(() => {})
    }
  }, [currentUser])

  const canRecordPayment = canPerformAction(activeUser, 'payments.record')
  const canVoidInvoice = canPerformAction(activeUser, 'invoices.void')

  const loadInvoices = async () => {
    try {
      setLoading(true)
      const data = await window.omega.invoices.list({ search })
      setInvoices(data)
      return data
    } catch (err) {
      console.error('Failed to load invoices:', err)
      return []
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!selectedInvoiceId) {
      loadInvoices()
    }
  }, [search, selectedInvoiceId])

  // Hotkeys 1..4 for payment method on active tender when not typing in text/number field (or Alt+1..4 anytime)
  useEffect(() => {
    if (!paymentInvoice) return
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      const matched = PAYMENT_METHODS.find((m) => m.key === e.key)
      if (matched && (!isTyping || e.altKey)) {
        e.preventDefault()
        updateTender(activeTenderIdx, 'method', matched.label)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [paymentInvoice, activeTenderIdx])

  const openQuickPayment = async (inv) => {
    const defaultMethod = getStoredMethod()
    setPaymentInvoice(inv)
    setTenders([{ amount: inv.balance > 0 ? String(inv.balance) : '', method: defaultMethod, referenceNo: '' }])
    setActiveTenderIdx(0)
    setCashReceived('')
    setPaymentError('')
    setPaymentHistory([])
    try {
      const history = await window.omega.payments.listByInvoice(inv.id)
      setPaymentHistory(history || [])
    } catch (err) {
      console.error('Failed to load payment history:', err)
    }
  }

  const updateTender = (idx, field, value) => {
    setTenders((prev) => {
      const next = [...prev]
      next[idx] = { ...next[idx], [field]: value }
      return next
    })
    if (field === 'method') {
      try { localStorage.setItem(LAST_METHOD_KEY, value) } catch (_) {}
    }
  }

  const handleToggleSplitTender = () => {
    if (tenders.length >= 2) {
      setTenders((prev) => [prev[0]])
      setActiveTenderIdx(0)
      return
    }
    const firstAmt = roundMoney(Number(tenders[0]?.amount) || 0)
    const remaining = Math.max(0, roundMoney((paymentInvoice?.balance || 0) - firstAmt))
    const secondMethod = tenders[0]?.method === 'Cash' ? 'Credit / Debit Card' : 'Cash'
    setTenders((prev) => [
      prev[0],
      { amount: remaining > 0 ? String(remaining) : '', method: secondMethod, referenceNo: '' }
    ])
    setActiveTenderIdx(1)
  }

  const handleQuickAmountPreset = (presetVal) => {
    const remainingOther = tenders.reduce(
      (sum, t, idx) => (idx === activeTenderIdx ? sum : sum + roundMoney(Number(t.amount) || 0)),
      0
    )
    const maxForThisRow = Math.max(0, roundMoney((paymentInvoice?.balance || 0) - remainingOther))
    const chosen = presetVal === 'full' ? maxForThisRow : Math.min(maxForThisRow, presetVal)
    updateTender(activeTenderIdx, 'amount', chosen > 0 ? String(chosen) : '')
  }

  const totalTenderAmount = roundMoney(
    tenders.reduce((sum, t) => sum + (Number(String(t.amount ?? '').trim()) || 0), 0)
  )
  const cashTenderTotal = roundMoney(
    tenders
      .filter((t) => t.method === 'Cash')
      .reduce((sum, t) => sum + (Number(String(t.amount ?? '').trim()) || 0), 0)
  )
  const parsedCashReceived = Number(String(cashReceived).trim())
  const cashChange =
    cashTenderTotal > 0 && Number.isFinite(parsedCashReceived) && parsedCashReceived >= cashTenderTotal
      ? roundMoney(parsedCashReceived - cashTenderTotal)
      : null

  const handleQuickPaymentSubmit = async (e) => {
    e.preventDefault()
    setPaymentError('')

    const validRows = []
    for (let i = 0; i < tenders.length; i++) {
      const rawStr = String(tenders[i].amount ?? '').trim()
      const amt = Number(rawStr)
      if (!rawStr || !Number.isFinite(amt) || amt <= 0) {
        setPaymentError(`Tender #${i + 1}: enter a valid positive payment amount.`)
        return
      }
      validRows.push({ ...tenders[i], amount: roundMoney(amt) })
    }

    const totalSum = roundMoney(validRows.reduce((s, r) => s + r.amount, 0))
    const invoiceBalance = roundMoney(paymentInvoice.balance)
    if (totalSum > invoiceBalance + 0.005) {
      setPaymentError(`Total tender (Rs. ${totalSum.toLocaleString()}) exceeds remaining balance (Rs. ${invoiceBalance.toLocaleString()}).`)
      return
    }

    const targetInvoice = paymentInvoice
    try {
      setIsSubmitting(true)
      for (const row of validRows) {
        await window.omega.payments.record({
          invoiceId: targetInvoice.id,
          amount: row.amount,
          paymentMethod: row.method,
          referenceNo: row.referenceNo
        })
      }
      try {
        localStorage.setItem(LAST_METHOD_KEY, validRows[validRows.length - 1].method)
        localStorage.setItem(LAST_INVOICE_KEY, String(targetInvoice.id))
      } catch (_) {}
      setLastPrintedInvoiceId(targetInvoice.id)
      setPaymentInvoice(null)

      const refreshed = await loadInvoices()
      const nextDue = refreshed.find(
        (inv) => inv.id !== targetInvoice.id && inv.paymentStatus !== 'void' && inv.balance > 0
      )
      const actions = [
        {
          label: 'Print Receipt',
          onClick: () => setSelectedInvoiceId(targetInvoice.id)
        }
      ]
      if (nextDue) {
        actions.push({
          label: `Next Invoice (${nextDue.invoiceNo})`,
          onClick: () => openQuickPayment(nextDue)
        })
      }
      showToast(`Recorded Rs. ${totalSum.toLocaleString()} for ${targetInvoice.invoiceNo}`, actions)
    } catch (err) {
      setPaymentError(err.message || 'Failed to record payment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCopyReminder = async (inv) => {
    const days = getDaysSinceIssued(inv.issuedAt)
    const msg = `Omega Engineers Service Station: Payment reminder for Invoice ${inv.invoiceNo} (${inv.registrationNo}) issued ${days} day(s) ago. Outstanding balance: Rs. ${inv.balance.toLocaleString()}. | ඔබගේ ${inv.invoiceNo} බිල්පතේ ඉතිරි මුදල රු. ${inv.balance.toLocaleString()} ගෙවීමට කාරුණිකව මතක් කරමු.`
    try {
      await navigator.clipboard.writeText(msg)
      showToast(`Reminder copied for ${inv.customerName} (${inv.invoiceNo})`)
    } catch (_) {
      showToast(`Reminder ready for ${inv.customerPhone}: Rs. ${inv.balance.toLocaleString()} due`)
    }
  }

  const openVoidModal = (inv) => {
    setVoidTarget(inv)
    setVoidReason('')
    setVoidError('')
  }

  const handleVoidSubmit = async (e) => {
    e.preventDefault()
    setVoidError('')
    if (voidReason.trim().length < 5) {
      setVoidError('Please enter a void reason of at least 5 characters.')
      return
    }
    try {
      setIsSubmitting(true)
      await window.omega.invoices.voidInvoice(voidTarget.id, voidReason.trim())
      const voidedNo = voidTarget.invoiceNo
      setVoidTarget(null)
      await loadInvoices()
      showToast(`Invoice ${voidedNo} marked void`)
    } catch (err) {
      setVoidError(err.message || 'Failed to void invoice.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (selectedInvoiceId) {
    return (
      <InvoicePrintView
        invoiceId={selectedInvoiceId}
        onBack={() => setSelectedInvoiceId(null)}
        onPaymentRecorded={loadInvoices}
      />
    )
  }

  // Summary metrics excluding void invoices
  const nonVoidInvoices = invoices.filter((inv) => inv.paymentStatus !== 'void')
  const outstandingInvoices = nonVoidInvoices.filter(
    (inv) => (inv.paymentStatus === 'unpaid' || inv.paymentStatus === 'partially_paid') && inv.balance > 0
  )
  const totalOutstanding = outstandingInvoices.reduce((sum, inv) => sum + (Number(inv.balance) || 0), 0)
  const totalCollected = nonVoidInvoices.reduce((sum, inv) => sum + (Number(inv.amountPaid) || 0), 0)
  const voidCount = invoices.filter((inv) => inv.paymentStatus === 'void').length

  const filteredInvoices = (() => {
    if (activeFilter === 'dues') {
      return [...outstandingInvoices].sort((a, b) => a.id - b.id)
    }
    if (activeFilter === 'all') {
      return invoices
    }
    return invoices.filter((inv) => inv.paymentStatus === activeFilter)
  })()

  const reprintCandidateId =
    lastPrintedInvoiceId && invoices.some((inv) => inv.id === lastPrintedInvoiceId)
      ? lastPrintedInvoiceId
      : nonVoidInvoices[0]?.id || null

  return (
    <div className="content-scrollable">
      {toast && (
        <div
          style={{
            position: 'fixed',
            bottom: '22px',
            right: '24px',
            zIndex: 1200,
            background: '#152033',
            color: '#FFFFFF',
            padding: '10px 14px',
            borderRadius: '8px',
            boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13px'
          }}
        >
          <CheckCircle2 size={16} color="#34D399" />
          <span>{toast.message}</span>
          {toast.actions?.map((act, idx) => (
            <button
              key={idx}
              type="button"
              className="btn btn-primary btn-sm"
              style={{ padding: '2px 8px' }}
              onClick={() => {
                setToast(null)
                act.onClick()
              }}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}

      {/* KPI Summary Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '14px', marginBottom: '16px' }}>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Total Outstanding Receivables
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: totalOutstanding > 0 ? 'var(--danger)' : 'var(--success-text)', marginTop: '4px' }}>
            Rs. {totalOutstanding.toLocaleString()}
          </div>
        </div>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Outstanding Invoices
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
            {outstandingInvoices.length}
          </div>
        </div>
        <div className="card" style={{ padding: '14px 18px' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
            Total Collected (Active Invoices)
          </div>
          <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--success-text)', marginTop: '4px' }}>
            Rs. {totalCollected.toLocaleString()}
          </div>
        </div>
      </div>

      {/* On-screen Void & Job Cancellation Workflow Note */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          padding: '10px 14px',
          marginBottom: '14px',
          background: '#F8FAFC',
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)',
          fontSize: '12px',
          color: 'var(--text-muted)'
        }}
      >
        <Info size={14} color="var(--primary)" style={{ flexShrink: 0 }} />
        <span>
          <strong>Billing &amp; Void Workflow:</strong> Invoices are generated from completed Job Cards (cancelled tasks are excluded). To undo an unpaid invoice, an Admin must <strong>void the invoice first</strong>, then cancel the Job Card if spare parts need to be restored to FIFO stock.
        </span>
      </div>

      {/* Top Toolbar */}
      <div className="toolbar">
        <div className="search-input-wrap">
          <span className="search-icon"><Search size={14} /></span>
          <input
            type="text"
            className="search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice no, job no, customer, vehicle..."
          />
        </div>
        {reprintCandidateId && (
          <button
            type="button"
            className="btn btn-secondary"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setSelectedInvoiceId(reprintCandidateId)}
          >
            <RotateCcw size={14} />
            <span>Reprint Last</span>
          </button>
        )}
      </div>

      {/* Filter Chips */}
      <div className="toolbar" style={{ marginBottom: '14px' }}>
        <div className="filter-chips">
          <button
            type="button"
            className={`chip ${activeFilter === 'all' ? 'active' : ''}`}
            onClick={() => setActiveFilter('all')}
          >
            All Invoices <span className="chip-count">{invoices.length}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'dues' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveFilter('dues')}
          >
            <AlertCircle size={13} color="var(--danger)" />
            <span>Outstanding Dues</span>
            <span className="chip-count">{outstandingInvoices.length}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'paid' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveFilter('paid')}
          >
            <CheckCircle2 size={13} color="var(--success)" />
            <span>Paid</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'partially_paid' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveFilter('partially_paid')}
          >
            <Clock size={13} color="var(--warning)" />
            <span>Partially Paid</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'unpaid' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveFilter('unpaid')}
          >
            <AlertCircle size={13} color="var(--danger)" />
            <span>Unpaid / Pending</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'void' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveFilter('void')}
          >
            <Ban size={13} color="var(--text-muted)" />
            <span>Voided</span>
            <span className="chip-count">{voidCount}</span>
          </button>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading invoices...
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            No invoice records found for this view.
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice No</th>
                <th>Job ID</th>
                <th>Customer</th>
                <th>Vehicle No</th>
                <th>Total Bill</th>
                <th>Amount Paid</th>
                <th>Balance Due</th>
                <th>Status</th>
                <th>Issued Date</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredInvoices.map((inv) => {
                const isVoid = inv.paymentStatus === 'void'
                const daysAge = getDaysSinceIssued(inv.issuedAt)
                return (
                  <tr key={inv.id} style={isVoid ? { opacity: 0.68 } : undefined}>
                    <td style={{ fontWeight: 800, color: 'var(--primary)' }}>{inv.invoiceNo}</td>
                    <td style={{ fontWeight: 600 }}>{inv.jobNo}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{inv.customerName}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{inv.customerPhone}</div>
                    </td>
                    <td>
                      <span style={{ fontWeight: 700 }}>{inv.registrationNo}</span>
                    </td>
                    <td style={{ fontWeight: 800 }}>Rs. {inv.total.toLocaleString()}</td>
                    <td style={{ color: 'var(--success-text)', fontWeight: 600 }}>
                      Rs. {inv.amountPaid.toLocaleString()}
                    </td>
                    <td style={{ color: !isVoid && inv.balance > 0 ? 'var(--danger)' : 'var(--text-muted)', fontWeight: 700 }}>
                      {isVoid ? '—' : `Rs. ${inv.balance.toLocaleString()}`}
                    </td>
                    <td><Badge status={inv.paymentStatus} /></td>
                    <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                      <div>{inv.issuedAt ? inv.issuedAt.slice(0, 10) : '—'}</div>
                      {!isVoid && inv.balance > 0 && (
                        <div style={{ fontSize: '10px', color: daysAge > 7 ? 'var(--danger)' : 'var(--text-muted)' }}>
                          {daysAge === 0 ? 'Today' : `${daysAge}d ago`}
                        </div>
                      )}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                          onClick={() => setSelectedInvoiceId(inv.id)}
                          title="Open print / view"
                        >
                          <Printer size={13} />
                          <span>Print / View</span>
                        </button>
                        {canRecordPayment && !isVoid && inv.balance > 0 && (
                          <button
                            type="button"
                            className="btn btn-success btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => openQuickPayment(inv)}
                          >
                            <CreditCard size={13} />
                            <span>Pay</span>
                          </button>
                        )}
                        {!isVoid && inv.balance > 0 && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            title="Copy payment reminder"
                            onClick={() => handleCopyReminder(inv)}
                          >
                            <Copy size={12} />
                            <span>Copy Reminder</span>
                          </button>
                        )}
                        {canVoidInvoice && inv.paymentStatus === 'unpaid' && inv.amountPaid === 0 && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => openVoidModal(inv)}
                          >
                            <Ban size={13} />
                            <span>Void</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Quick Payment Pad & Installments Modal (UX-04) */}
      {paymentInvoice && (
        <Modal
          isOpen={true}
          title={`Payment Pad — ${paymentInvoice.invoiceNo} (Balance Rs. ${paymentInvoice.balance.toLocaleString()})`}
          size="lg"
          onClose={() => setPaymentInvoice(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPaymentInvoice(null)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="payment-pad-form"
                className="btn btn-primary"
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Recording...' : `Record Rs. ${totalTenderAmount.toLocaleString()}`}
              </button>
            </>
          }
        >
          {paymentError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {paymentError}
            </div>
          )}

          <div style={{ padding: '12px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', marginBottom: '14px', fontSize: '13px', display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Total Bill</div>
              <strong>Rs. {paymentInvoice.total.toLocaleString()}</strong>
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Paid So Far</div>
              <strong style={{ color: 'var(--success-text)' }}>Rs. {paymentInvoice.amountPaid.toLocaleString()}</strong>
            </div>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Balance Due</div>
              <strong style={{ color: 'var(--danger)', fontSize: '15px' }}>Rs. {paymentInvoice.balance.toLocaleString()}</strong>
            </div>
          </div>

          <form id="payment-pad-form" onSubmit={handleQuickPaymentSubmit}>
            {/* Quick amount presets for the focused tender row */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '6px' }}>
              <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickAmountPreset('full')}>
                  Full
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickAmountPreset(5000)}>
                  5,000
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickAmountPreset(10000)}>
                  10,000
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleQuickAmountPreset(20000)}>
                  20,000
                </button>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                onClick={handleToggleSplitTender}
              >
                {tenders.length >= 2 ? <Trash2 size={12} /> : <Plus size={12} />}
                <span>{tenders.length >= 2 ? 'Single Payment' : 'Split Tender (2nd Method)'}</span>
              </button>
            </div>

            {tenders.map((t, idx) => (
              <div
                key={idx}
                onClick={() => setActiveTenderIdx(idx)}
                style={{
                  padding: '12px',
                  marginBottom: '10px',
                  borderRadius: 'var(--radius-md)',
                  border: activeTenderIdx === idx ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                  background: activeTenderIdx === idx ? '#F8FAFF' : '#FFFFFF'
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-main)' }}>
                    {tenders.length > 1 ? `Tender #${idx + 1}` : 'Payment Tender'}
                  </span>
                  <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                    {PAYMENT_METHODS.map((m) => (
                      <button
                        key={m.label}
                        type="button"
                        className={`chip ${t.method === m.label ? 'active' : ''}`}
                        style={{ padding: '4px 10px', fontSize: '11px' }}
                        onClick={(ev) => {
                          ev.stopPropagation()
                          setActiveTenderIdx(idx)
                          updateTender(idx, 'method', m.label)
                        }}
                      >
                        {m.short}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Amount (Rs.) <span className="req">*</span></label>
                    <input
                      type="number"
                      step="any"
                      className="form-input"
                      value={t.amount}
                      onFocus={() => setActiveTenderIdx(idx)}
                      onChange={(e) => updateTender(idx, 'amount', e.target.value)}
                      required
                      autoFocus={idx === 0}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Reference No.</label>
                    <input
                      type="text"
                      className="form-input"
                      value={t.referenceNo}
                      onFocus={() => setActiveTenderIdx(idx)}
                      onChange={(e) => updateTender(idx, 'referenceNo', e.target.value)}
                      placeholder="Card slip / bank ref (optional)"
                    />
                  </div>
                </div>
              </div>
            ))}

            {/* Cash Received & Live Change Calculator */}
            {cashTenderTotal > 0 && (
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '10px 12px', background: '#F0FDF4', border: '1px solid #BBF7D0', borderRadius: 'var(--radius-md)', marginBottom: '10px' }}>
                <div style={{ flex: 1 }}>
                  <label className="form-label" style={{ marginBottom: '2px', fontSize: '11px' }}>Cash Received (for change calculation)</label>
                  <input
                    type="number"
                    step="any"
                    className="form-input"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={`e.g. ${cashTenderTotal}`}
                  />
                </div>
                <div style={{ textAlign: 'right', minWidth: '140px' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Change</div>
                  <strong style={{ fontSize: '16px', color: '#15803D' }}>
                    Rs. {cashChange !== null ? cashChange.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                  </strong>
                </div>
              </div>
            )}

            <div style={{ fontSize: '11px', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
              <span>Hotkeys: Alt+1 Cash • Alt+2 Card • Alt+3 Transfer • Enter to record</span>
              <span>
                Remaining after payment:{' '}
                <strong>
                  Rs. {Math.max(0, roundMoney(paymentInvoice.balance - totalTenderAmount)).toLocaleString()}
                </strong>
              </span>
            </div>
          </form>

          {/* Installment History */}
          {paymentHistory.length > 0 && (
            <div style={{ marginTop: '14px', paddingTop: '12px', borderTop: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-main)' }}>
                Previous Installments ({paymentHistory.length})
              </div>
              <table className="data-table" style={{ fontSize: '12px' }}>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Method</th>
                    <th>Ref</th>
                    <th>Recorded By</th>
                    <th style={{ textAlign: 'right' }}>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {paymentHistory.map((p) => (
                    <tr key={p.id}>
                      <td>{p.paymentDate ? p.paymentDate.slice(0, 10) : '—'}</td>
                      <td>{p.paymentMethod}</td>
                      <td>{p.referenceNo || '—'}</td>
                      <td>{p.recordedByName || 'System'}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700 }}>Rs. {p.amount.toLocaleString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Modal>
      )}

      {/* Void Invoice Modal (Admin Only) */}
      {voidTarget && (
        <Modal
          isOpen={true}
          title={`Void Invoice: ${voidTarget.invoiceNo}`}
          onClose={() => setVoidTarget(null)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setVoidTarget(null)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleVoidSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Voiding...' : 'Confirm Void Invoice'}
              </button>
            </>
          }
        >
          {voidError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {voidError}
            </div>
          )}
          <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: '6px', padding: '10px 12px', marginBottom: '14px', fontSize: '12px', color: '#92400E' }}>
            <strong>Void &amp; Re-issue Workflow:</strong> Voiding marks <strong>{voidTarget.invoiceNo}</strong> permanently void and writes an audit record. If the repair order must be undone, cancel Job Card <strong>{voidTarget.jobNo}</strong> afterwards to restore consumed FIFO stock.
          </div>
          <form onSubmit={handleVoidSubmit}>
            <div className="form-group">
              <label className="form-label">Void Reason (min 5 characters) <span className="req">*</span></label>
              <textarea
                className="form-textarea"
                rows={3}
                value={voidReason}
                onChange={(e) => setVoidReason(e.target.value)}
                placeholder="e.g. Incorrect labour charge entered before finalizing bill"
                required
                autoFocus
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
