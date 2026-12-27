import React, { useEffect, useState } from 'react'
import {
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
import { toast } from 'sonner'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { InvoicePrintView } from './InvoicePrintView'
import { canPerformAction } from '../utils/actionPermissions'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, SearchInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { FilterChip } from '@/components/ui/filter-chip'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'
import { cn } from '@/lib/utils'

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
  const [activeFilter, setActiveFilter] = useState('all')
  const [lastPrintedInvoiceId, setLastPrintedInvoiceId] = useState(getStoredLastInvoiceId)

  const [paymentInvoice, setPaymentInvoice] = useState(null)
  const [paymentHistory, setPaymentHistory] = useState([])
  const [tenders, setTenders] = useState([{ amount: '', method: getStoredMethod(), referenceNo: '' }])
  const [activeTenderIdx, setActiveTenderIdx] = useState(0)
  const [cashReceived, setCashReceived] = useState('')
  const [paymentError, setPaymentError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [voidTarget, setVoidTarget] = useState(null)
  const [voidReason, setVoidReason] = useState('')
  const [voidError, setVoidError] = useState('')

  const showToast = (message, actions = []) => {
    const opts = { duration: 6000 }
    if (actions[0]) {
      opts.action = { label: actions[0].label, onClick: actions[0].onClick }
    }
    if (actions[1]) {
      opts.cancel = { label: actions[1].label, onClick: actions[1].onClick }
    }
    toast.success(message, opts)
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
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* KPI Summary Strip */}
      <div className="mb-4 grid grid-cols-1 gap-3.5 sm:grid-cols-3">
        <Card>
          <CardContent className="px-4.5 py-3.5">
            <div className="text-[11px] font-bold uppercase text-muted-foreground">
              Total Outstanding Receivables
            </div>
            <div
              className={cn(
                'mt-1 text-[22px] font-extrabold',
                totalOutstanding > 0 ? 'text-danger' : 'text-success-foreground'
              )}
            >
              Rs. {totalOutstanding.toLocaleString()}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4.5 py-3.5">
            <div className="text-[11px] font-bold uppercase text-muted-foreground">
              Outstanding Invoices
            </div>
            <div className="mt-1 text-[22px] font-extrabold text-foreground">
              {outstandingInvoices.length}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="px-4.5 py-3.5">
            <div className="text-[11px] font-bold uppercase text-muted-foreground">
              Total Collected (Active Invoices)
            </div>
            <div className="mt-1 text-[22px] font-extrabold text-success-foreground">
              Rs. {totalCollected.toLocaleString()}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* On-screen Void & Job Cancellation Workflow Note */}
      <div className="mb-3.5 flex items-center gap-2 rounded-[10px] border border-border bg-[#F8FAFC] px-3.5 py-2.5 text-[12px] text-muted-foreground">
        <Info size={14} className="shrink-0 text-primary" />
        <span>
          <strong className="text-foreground">Billing &amp; Void Workflow:</strong> Invoices are generated from completed Job Cards (cancelled tasks are excluded). To undo an unpaid invoice, an Admin must <strong className="text-foreground">void the invoice first</strong>, then cancel the Job Card if spare parts need to be restored to FIFO stock.
        </span>
      </div>

      {/* Top Toolbar */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3.5">
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by invoice no, job no, customer, vehicle..."
        />
        {reprintCandidateId && (
          <Button variant="secondary" onClick={() => setSelectedInvoiceId(reprintCandidateId)}>
            <RotateCcw size={14} />
            <span>Reprint Last</span>
          </Button>
        )}
      </div>

      {/* Filter Chips */}
      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <FilterChip active={activeFilter === 'all'} count={invoices.length} onClick={() => setActiveFilter('all')}>
          All Invoices
        </FilterChip>
        <FilterChip active={activeFilter === 'dues'} count={outstandingInvoices.length} onClick={() => setActiveFilter('dues')}>
          <AlertCircle size={13} className={activeFilter === 'dues' ? 'text-white' : 'text-danger'} />
          <span>Outstanding Dues</span>
        </FilterChip>
        <FilterChip active={activeFilter === 'paid'} onClick={() => setActiveFilter('paid')}>
          <CheckCircle2 size={13} className={activeFilter === 'paid' ? 'text-white' : 'text-success'} />
          <span>Paid</span>
        </FilterChip>
        <FilterChip active={activeFilter === 'partially_paid'} onClick={() => setActiveFilter('partially_paid')}>
          <Clock size={13} className={activeFilter === 'partially_paid' ? 'text-white' : 'text-warning'} />
          <span>Partially Paid</span>
        </FilterChip>
        <FilterChip active={activeFilter === 'unpaid'} onClick={() => setActiveFilter('unpaid')}>
          <AlertCircle size={13} className={activeFilter === 'unpaid' ? 'text-white' : 'text-danger'} />
          <span>Unpaid / Pending</span>
        </FilterChip>
        <FilterChip active={activeFilter === 'void'} count={voidCount} onClick={() => setActiveFilter('void')}>
          <Ban size={13} className={activeFilter === 'void' ? 'text-white' : 'text-muted-foreground'} />
          <span>Voided</span>
        </FilterChip>
      </div>

      {/* Invoices Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-2/3" />
          </div>
        ) : filteredInvoices.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-muted-foreground">
            No invoice records found for this view.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Invoice No</TableHead>
                  <TableHead>Job ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Vehicle No</TableHead>
                  <TableHead>Total Bill</TableHead>
                  <TableHead>Amount Paid</TableHead>
                  <TableHead>Balance Due</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Issued Date</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredInvoices.map((inv) => {
                  const isVoid = inv.paymentStatus === 'void'
                  const daysAge = getDaysSinceIssued(inv.issuedAt)
                  return (
                    <TableRow key={inv.id} className={isVoid ? 'opacity-68' : undefined}>
                      <TableCell className="font-extrabold text-primary">{inv.invoiceNo}</TableCell>
                      <TableCell className="font-semibold">{inv.jobNo}</TableCell>
                      <TableCell>
                        <div className="font-semibold">{inv.customerName}</div>
                        <div className="text-[11px] text-muted-foreground">{inv.customerPhone}</div>
                      </TableCell>
                      <TableCell className="font-bold">{inv.registrationNo}</TableCell>
                      <TableCell className="font-extrabold">Rs. {inv.total.toLocaleString()}</TableCell>
                      <TableCell className="font-semibold text-success-foreground">
                        Rs. {inv.amountPaid.toLocaleString()}
                      </TableCell>
                      <TableCell className={cn('font-bold', !isVoid && inv.balance > 0 ? 'text-danger' : 'text-muted-foreground')}>
                        {isVoid ? '—' : `Rs. ${inv.balance.toLocaleString()}`}
                      </TableCell>
                      <TableCell><Badge status={inv.paymentStatus} /></TableCell>
                      <TableCell className="text-[12px] text-muted-foreground">
                        <div>{inv.issuedAt ? inv.issuedAt.slice(0, 10) : '—'}</div>
                        {!isVoid && inv.balance > 0 && (
                          <div className={cn('text-[10px]', daysAge > 7 ? 'text-danger' : 'text-muted-foreground')}>
                            {daysAge === 0 ? 'Today' : `${daysAge}d ago`}
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1.5">
                          <Button size="sm" onClick={() => setSelectedInvoiceId(inv.id)} title="Open print / view">
                            <Printer size={13} />
                            <span>Print / View</span>
                          </Button>
                          {canRecordPayment && !isVoid && inv.balance > 0 && (
                            <Button size="sm" variant="success" onClick={() => openQuickPayment(inv)}>
                              <CreditCard size={13} />
                              <span>Pay</span>
                            </Button>
                          )}
                          {!isVoid && inv.balance > 0 && (
                            <Button size="sm" variant="secondary" title="Copy payment reminder" onClick={() => handleCopyReminder(inv)}>
                              <Copy size={12} />
                              <span>Copy Reminder</span>
                            </Button>
                          )}
                          {canVoidInvoice && inv.paymentStatus === 'unpaid' && inv.amountPaid === 0 && (
                            <Button size="sm" variant="destructive" onClick={() => openVoidModal(inv)}>
                              <Ban size={13} />
                              <span>Void</span>
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Quick Payment Pad & Installments Modal */}
      {paymentInvoice && (
        <Modal
          isOpen={true}
          title={`Payment Pad — ${paymentInvoice.invoiceNo} (Balance Rs. ${paymentInvoice.balance.toLocaleString()})`}
          size="lg"
          onClose={() => setPaymentInvoice(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setPaymentInvoice(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" form="payment-pad-form" disabled={isSubmitting}>
                {isSubmitting ? 'Recording...' : `Record Rs. ${totalTenderAmount.toLocaleString()}`}
              </Button>
            </>
          }
        >
          {paymentError && <Alert variant="destructive" className="mb-3">{paymentError}</Alert>}

          <div className="mb-3.5 grid grid-cols-3 gap-2.5 rounded-[10px] bg-background p-3 text-[13px]">
            <div>
              <div className="text-[11px] text-muted-foreground">Total Bill</div>
              <strong>Rs. {paymentInvoice.total.toLocaleString()}</strong>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Paid So Far</div>
              <strong className="text-success-foreground">Rs. {paymentInvoice.amountPaid.toLocaleString()}</strong>
            </div>
            <div>
              <div className="text-[11px] text-muted-foreground">Balance Due</div>
              <strong className="text-[15px] text-danger">Rs. {paymentInvoice.balance.toLocaleString()}</strong>
            </div>
          </div>

          <form id="payment-pad-form" onSubmit={handleQuickPaymentSubmit} className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Button size="sm" variant="secondary" onClick={() => handleQuickAmountPreset('full')}>Full</Button>
                <Button size="sm" variant="secondary" onClick={() => handleQuickAmountPreset(5000)}>5,000</Button>
                <Button size="sm" variant="secondary" onClick={() => handleQuickAmountPreset(10000)}>10,000</Button>
                <Button size="sm" variant="secondary" onClick={() => handleQuickAmountPreset(20000)}>20,000</Button>
              </div>
              <Button size="sm" variant="secondary" onClick={handleToggleSplitTender}>
                {tenders.length >= 2 ? <Trash2 size={12} /> : <Plus size={12} />}
                <span>{tenders.length >= 2 ? 'Single Payment' : 'Split Tender (2nd Method)'}</span>
              </Button>
            </div>

            {tenders.map((t, idx) => (
              <div
                key={idx}
                onClick={() => setActiveTenderIdx(idx)}
                className={cn(
                  'rounded-[10px] border p-3 transition-colors',
                  activeTenderIdx === idx ? 'border-primary bg-[#F8FAFF]' : 'border-border bg-card'
                )}
              >
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-foreground">
                    {tenders.length > 1 ? `Tender #${idx + 1}` : 'Payment Tender'}
                  </span>
                  <div className="flex flex-wrap gap-1">
                    {PAYMENT_METHODS.map((m) => (
                      <FilterChip
                        key={m.label}
                        active={t.method === m.label}
                        className="px-2.5 py-1 text-[11px]"
                        onClick={(ev) => {
                          ev.stopPropagation()
                          setActiveTenderIdx(idx)
                          updateTender(idx, 'method', m.label)
                        }}
                      >
                        {m.short}
                      </FilterChip>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label required>Amount (Rs.)</Label>
                    <Input
                      type="number"
                      step="any"
                      value={t.amount}
                      onFocus={() => setActiveTenderIdx(idx)}
                      onChange={(e) => updateTender(idx, 'amount', e.target.value)}
                      required
                      autoFocus={idx === 0}
                    />
                  </div>
                  <div>
                    <Label>Reference No.</Label>
                    <Input
                      type="text"
                      value={t.referenceNo}
                      onFocus={() => setActiveTenderIdx(idx)}
                      onChange={(e) => updateTender(idx, 'referenceNo', e.target.value)}
                      placeholder="Card slip / bank ref (optional)"
                    />
                  </div>
                </div>
              </div>
            ))}

            {cashTenderTotal > 0 && (
              <div className="flex items-center gap-3 rounded-[10px] border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2.5">
                <div className="flex-1">
                  <Label className="mb-1 text-[11px]">Cash Received (for change calculation)</Label>
                  <Input
                    type="number"
                    step="any"
                    value={cashReceived}
                    onChange={(e) => setCashReceived(e.target.value)}
                    placeholder={`e.g. ${cashTenderTotal}`}
                  />
                </div>
                <div className="min-w-[140px] text-right">
                  <div className="text-[11px] text-muted-foreground">Change</div>
                  <strong className="text-[16px] text-[#15803D]">
                    Rs. {cashChange !== null ? cashChange.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '0.00'}
                  </strong>
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-muted-foreground">
              <span>Hotkeys: Alt+1 Cash • Alt+2 Card • Alt+3 Transfer • Enter to record</span>
              <span>
                Remaining after payment:{' '}
                <strong className="text-foreground">
                  Rs. {Math.max(0, roundMoney(paymentInvoice.balance - totalTenderAmount)).toLocaleString()}
                </strong>
              </span>
            </div>
          </form>

          {paymentHistory.length > 0 && (
            <div className="mt-4 border-t border-border pt-3">
              <div className="mb-2 text-[12px] font-bold text-foreground">
                Previous Installments ({paymentHistory.length})
              </div>
              <div className="overflow-x-auto rounded-[8px] border border-border">
                <Table className="text-[12px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Ref</TableHead>
                      <TableHead>Recorded By</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paymentHistory.map((p) => (
                      <TableRow key={p.id}>
                        <TableCell>{p.paymentDate ? p.paymentDate.slice(0, 10) : '—'}</TableCell>
                        <TableCell>{p.paymentMethod}</TableCell>
                        <TableCell>{p.referenceNo || '—'}</TableCell>
                        <TableCell>{p.recordedByName || 'System'}</TableCell>
                        <TableCell className="text-right font-bold">Rs. {p.amount.toLocaleString()}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* Void Invoice Modal */}
      {voidTarget && (
        <Modal
          isOpen={true}
          title={`Void Invoice: ${voidTarget.invoiceNo}`}
          onClose={() => setVoidTarget(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setVoidTarget(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button variant="destructive" onClick={handleVoidSubmit} disabled={isSubmitting}>
                {isSubmitting ? 'Voiding...' : 'Confirm Void Invoice'}
              </Button>
            </>
          }
        >
          {voidError && <Alert variant="destructive" className="mb-3">{voidError}</Alert>}
          <Alert variant="warning" className="mb-3.5 border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]">
            <strong>Void &amp; Re-issue Workflow:</strong> Voiding marks <strong>{voidTarget.invoiceNo}</strong> permanently void and writes an audit record. If the repair order must be undone, cancel Job Card <strong>{voidTarget.jobNo}</strong> afterwards to restore consumed FIFO stock.
          </Alert>
          <form onSubmit={handleVoidSubmit}>
            <div>
              <Label required>Void Reason (min 5 characters)</Label>
              <Textarea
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
