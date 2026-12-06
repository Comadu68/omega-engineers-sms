import React, { useEffect, useState } from 'react'
import {
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Printer,
  CreditCard,
  Ban,
  Info
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { InvoicePrintView } from './InvoicePrintView'
import { canPerformAction } from '../utils/actionPermissions'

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

  // Quick payment & installment history modal
  const [paymentInvoice, setPaymentInvoice] = useState(null)
  const [paymentHistory, setPaymentHistory] = useState([])
  const [paymentAmount, setPaymentAmount] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('Cash')
  const [referenceNo, setReferenceNo] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Void invoice modal
  const [voidTarget, setVoidTarget] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')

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
    } catch (err) {
      console.error('Failed to load invoices:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!selectedInvoiceId) {
      loadInvoices()
    }
  }, [search, selectedInvoiceId])

  const openQuickPayment = async (inv) => {
    setPaymentInvoice(inv)
    setPaymentAmount(inv.balance > 0 ? String(inv.balance) : '')
    setPaymentMethod('Cash')
    setReferenceNo('')
    setPaymentError('')
    setPaymentHistory([])
    try {
      const history = await window.omega.payments.listByInvoice(inv.id)
      setPaymentHistory(history || [])
    } catch (err) {
      console.error('Failed to load payment history:', err)
    }
  }

  const handleQuickPaymentSubmit = async (e) => {
    e.preventDefault()
    setPaymentError('')
    const amt = Number(String(paymentAmount).trim())
    if (!Number.isFinite(amt) || amt <= 0) {
      setPaymentError('Please enter a valid positive payment amount.')
      return
    }
    if (Math.round(amt * 100) > Math.round((Number(paymentInvoice.balance) || 0) * 100)) {
      setPaymentError(`Payment cannot exceed the remaining balance of Rs. ${paymentInvoice.balance.toLocaleString()}.`)
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.payments.record({
        invoiceId: paymentInvoice.id,
        amount: amt,
        paymentMethod,
        referenceNo
      })
      setPaymentInvoice(null)
      loadInvoices()
    } catch (err) {
      setPaymentError(err.message || 'Failed to record payment.')
    } finally {
      setIsSubmitting(false)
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
      setVoidTarget(null)
      loadInvoices()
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

  return (
    <div className="content-scrollable">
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

      {/* Quick Payment & Installments Modal */}
      {paymentInvoice && (
        <Modal
          isOpen={true}
          title={`Record Payment for ${paymentInvoice.invoiceNo}`}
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
                type="button"
                className="btn btn-primary"
                onClick={handleQuickPaymentSubmit}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Recording...' : 'Record Payment'}
              </button>
            </>
          }
        >
          {paymentError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {paymentError}
            </div>
          )}

          <div style={{ padding: '12px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', marginBottom: '14px', fontSize: '13px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span>Total Invoice Bill:</span>
              <strong>Rs. {paymentInvoice.total.toLocaleString()}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
              <span>Paid So Far:</span>
              <strong style={{ color: 'var(--success-text)' }}>Rs. {paymentInvoice.amountPaid.toLocaleString()}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 800, color: 'var(--danger)' }}>
              <span>Remaining Balance:</span>
              <span>Rs. {paymentInvoice.balance.toLocaleString()}</span>
            </div>
          </div>

          <form onSubmit={handleQuickPaymentSubmit}>
            <div className="form-group">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                <label className="form-label" style={{ margin: 0 }}>Payment Amount (Rs.) <span className="req">*</span></label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPaymentAmount(String(paymentInvoice.balance))}
                  >
                    Full Balance
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPaymentAmount(String(Math.round((paymentInvoice.balance / 2) * 100) / 100))}
                  >
                    50%
                  </button>
                </div>
              </div>
              <input
                type="number"
                step="any"
                className="form-input"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                required
                autoFocus
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Payment Method</label>
                <select
                  className="form-select"
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  <option>Cash</option>
                  <option>Credit / Debit Card</option>
                  <option>Bank Transfer</option>
                  <option>Cheque</option>
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Reference No.</label>
                <input
                  type="text"
                  className="form-input"
                  value={referenceNo}
                  onChange={(e) => setReferenceNo(e.target.value)}
                  placeholder="Optional reference"
                />
              </div>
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
