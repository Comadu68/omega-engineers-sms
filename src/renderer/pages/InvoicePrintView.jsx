import React, { useEffect, useState } from 'react'
import { ArrowLeft, CreditCard, Printer, AlertTriangle, Scissors, FileText, Receipt, Tag } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow
} from '@/components/ui/table'

const PAYMENT_METHODS = ['Cash', 'Credit / Debit Card', 'Bank Transfer', 'Cheque']

const formatMoney = (val) =>
  (Number(val) || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })

const formatReceiptDateTime = (raw) => {
  if (!raw) return '—'
  const normalized = String(raw).includes('T') ? String(raw) : String(raw).replace(' ', 'T')
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return String(raw)
  return d
    .toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    })
    .replace(/\b(am|pm)\b/i, (m) => m.toUpperCase())
}

const formatReceiptDateOnly = (raw) => {
  if (!raw) return '—'
  const match = String(raw).match(/^(\d{4})-(\d{2})-(\d{2})/)
  const d = match
    ? new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
    : new Date(raw)
  if (Number.isNaN(d.getTime())) return String(raw)
  return d.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric'
  })
}

const toTitleCase = (name) => {
  if (!name) return ''
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase())
}

const formatSriLankanPhone = (phone) => {
  if (!phone) return ''
  const trimmed = String(phone).trim()
  const digits = trimmed.replace(/\D/g, '')
  if (digits.length === 10 && digits.startsWith('0')) {
    return `${digits.slice(0, 3)} ${digits.slice(3, 6)} ${digits.slice(6)}`
  }
  return trimmed
}

const cleanPosDescription = (desc) => {
  if (!desc) return ''
  return String(desc)
    .replace(/\s*\[Batch:[^\]]+\]/gi, '')
    .replace(/\s*\(([A-Z0-9-]+)\)\s*$/i, '')
    .trim()
}

const splitStationHeader = (name) => {
  const clean = String(name || '').trim()
  const match = clean.match(/^(.+?)\s+(SERVICE STATION)$/i)
  if (match) return [match[1].trim(), match[2].toUpperCase()]
  return [clean]
}

export const InvoicePrintView = ({ invoiceId, onBack, onPaymentRecorded }) => {
  const [invoice, setInvoice] = useState(null)
  const [stationSettings, setStationSettings] = useState({
    station_name: 'OMEGA ENGINEERS SERVICE STATION',
    company_name: 'Solotrade Company',
    station_address: '123 Galle Road, Colombo',
    station_phone: '011 234 5678',
    currency_symbol: 'Rs.'
  })
  const [printMode, setPrintMode] = useState('a4')
  const [loading, setLoading] = useState(true)
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false)
  const [paymentForm, setPaymentForm] = useState({
    amount: '',
    paymentMethod: 'Cash',
    referenceNo: '',
    notes: ''
  })
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadInvoice = async () => {
    try {
      setLoading(true)
      const [data, allSettings] = await Promise.all([
        window.omega.invoices.get(invoiceId),
        window.omega.settings.getAll().catch(() => null)
      ])
      setInvoice(data)
      if (allSettings) {
        setStationSettings((prev) => ({ ...prev, ...allSettings }))
      }
      if (data) {
        setPaymentForm((prev) => ({
          ...prev,
          amount: data.balance > 0 ? String(data.balance) : ''
        }))
      }
    } catch (err) {
      console.error('Failed to load invoice:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInvoice()
  }, [invoiceId])

  const handlePrint = () => {
    window.print()
  }

  const handleRecordPayment = async (e) => {
    e.preventDefault()
    setFormError('')
    const amt = parseFloat(paymentForm.amount)
    if (isNaN(amt) || amt <= 0) {
      setFormError('Please enter a valid positive payment amount.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.payments.record({
        invoiceId: invoice.id,
        amount: amt,
        paymentMethod: paymentForm.paymentMethod,
        referenceNo: paymentForm.referenceNo,
        notes: paymentForm.notes
      })
      setIsPaymentModalOpen(false)
      toast.success('Payment receipt recorded.')
      loadInvoice()
      if (onPaymentRecorded) onPaymentRecorded()
    } catch (err) {
      setFormError(err.message || 'Failed to record payment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading || !invoice) {
    return (
      <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
        <div className="mx-auto max-w-[840px] space-y-4">
          <Skeleton className="h-10 w-64" />
          <Skeleton className="h-[520px] w-full rounded-[14px]" />
        </div>
      </div>
    )
  }

  const stationName = (stationSettings.station_name || 'OMEGA ENGINEERS SERVICE STATION').toUpperCase()
  const companyName = stationSettings.company_name || 'Solotrade Company'
  const stationAddress = stationSettings.station_address || '123 Galle Road, Colombo'
  const stationPhone = stationSettings.station_phone || '011 234 5678'
  const currency = stationSettings.currency_symbol || 'Rs.'

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Top action toolbar (hidden on print) */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5 no-print">
        <div className="flex items-center gap-3">
          <Button size="sm" variant="secondary" onClick={onBack}>
            <ArrowLeft size={13} />
            <span>Back to Invoices</span>
          </Button>
          <h2 className="m-0 text-[18px] font-extrabold text-foreground">
            Invoice &amp; Receipt Print Center
          </h2>
          <Badge status={invoice.paymentStatus} />
        </div>

        <div className="flex flex-wrap gap-2.5">
          {invoice.balance > 0 && (
            <Button variant="success" onClick={() => setIsPaymentModalOpen(true)}>
              <CreditCard size={15} />
              <span>Record Payment (Balance: {currency} {invoice.balance.toLocaleString()})</span>
            </Button>
          )}
          <Button onClick={handlePrint}>
            <Printer size={15} />
            <span>
              Print {printMode === 'pos' ? '80mm POS Receipt' : printMode === 'sticker' ? 'Service Sticker' : 'A4 Bill + Sticker'}
            </span>
          </Button>
        </div>
      </div>

      {/* Print Format Mode Switcher */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-card px-4 py-2.5 no-print">
        <div className="text-[12px] font-bold text-muted-foreground">
          SELECT PRINT LAYOUT FORMAT:
        </div>
        <Tabs value={printMode} onValueChange={setPrintMode}>
          <TabsList className="border-0 bg-transparent p-0">
            <TabsTrigger value="a4" className="rounded-full border border-border px-3.5 py-1.5">
              <FileText size={14} />
              <span>A4 Official Invoice + Sticker</span>
            </TabsTrigger>
            <TabsTrigger value="pos" className="rounded-full border border-border px-3.5 py-1.5">
              <Receipt size={14} />
              <span>80mm POS Thermal Receipt</span>
            </TabsTrigger>
            <TabsTrigger value="sticker" className="rounded-full border border-border px-3.5 py-1.5">
              <Tag size={14} />
              <span>Windshield Service Sticker Only</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>
      </div>

      {/* MODE 1: A4 OFFICIAL INVOICE + SERVICE STICKER */}
      {printMode === 'a4' && (
        <div className="invoice-paper print-target">
          <div className="mb-5 flex justify-between border-b-2 border-[#152033] pb-4">
            <div>
              <div className="text-[18px] font-extrabold tracking-[0.5px] text-[#152033]">
                {stationName}
              </div>
              <div className="mt-0.5 text-[12px] text-[#6B778C]">
                {companyName} • {stationAddress}
              </div>
              <div className="text-[12px] text-[#6B778C]">
                Tel: {stationPhone} • Email: service@omegaengineers.lk
              </div>
            </div>

            <div className="text-right">
              <div className="text-[18px] font-extrabold text-primary">INVOICE / BILL</div>
              <div className="mt-0.5 text-[13px] font-bold">No: {invoice.invoiceNo}</div>
              <div className="text-[12px] text-[#6B778C]">
                Date: {invoice.issuedAt ? invoice.issuedAt.slice(0, 10) : '—'}
              </div>
            </div>
          </div>

          <div className="mb-5 grid grid-cols-4 gap-4 border-b border-[#E4E9F2] py-3 text-[13px]">
            <div>
              <div className="text-[11px] font-bold uppercase text-[#6B778C]">BILLED TO</div>
              <div className="mt-0.5 font-bold">{invoice.customerName}</div>
              <div className="text-[12px] text-[#6B778C]">{invoice.customerPhone}</div>
              {invoice.customerAddress && <div className="text-[11px] text-[#6B778C]">{invoice.customerAddress}</div>}
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-[#6B778C]">VEHICLE</div>
              <div className="mt-0.5 font-extrabold text-primary">{invoice.registrationNo}</div>
              <div className="text-[12px] text-[#6B778C]">{invoice.vehicleMake} {invoice.vehicleModel}</div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-[#6B778C]">JOB CARD</div>
              <div className="mt-0.5 font-bold">{invoice.jobNo}</div>
              <div className="text-[12px] text-[#6B778C]">
                {invoice.jobCompletedAt ? `Done: ${invoice.jobCompletedAt.slice(0, 10)}` : 'In Service'}
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold uppercase text-[#6B778C]">TECHNICIAN</div>
              <div className="mt-0.5 font-bold">{invoice.mechanicName || 'Workshop Staff'}</div>
            </div>
          </div>

          <div className="mb-5 border border-[#E4E9F2]">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-10">#</TableHead>
                  <TableHead>Item / Service Description</TableHead>
                  <TableHead className="w-20 text-center">Type</TableHead>
                  <TableHead className="w-15 text-center">Qty</TableHead>
                  <TableHead className="w-30 text-right">Unit Price</TableHead>
                  <TableHead className="w-30 text-right">Amount ({currency})</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {invoice.items.map((item, idx) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-[#6B778C]">{idx + 1}</TableCell>
                    <TableCell className="font-semibold">{item.description}</TableCell>
                    <TableCell className="text-center">
                      <span
                        className={
                          item.lineType === 'service'
                            ? 'rounded bg-[#EEF2FF] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#4361EE]'
                            : 'rounded bg-[#FEF6EC] px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#B26A0E]'
                        }
                      >
                        {item.lineType}
                      </span>
                    </TableCell>
                    <TableCell className="text-center font-semibold">{item.qty}</TableCell>
                    <TableCell className="text-right text-[#6B778C]">{item.unitPrice.toLocaleString()}</TableCell>
                    <TableCell className="text-right font-bold">{item.lineTotal.toLocaleString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="mb-6 flex items-start justify-between gap-4">
            <div className="max-w-[340px] flex-1">
              <div className="mb-1.5 text-[12px] font-bold text-[#152033]">
                Payment Receipts ({invoice.payments?.length || 0})
              </div>
              {invoice.payments?.length === 0 ? (
                <div className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#E35757]">
                  <AlertTriangle size={13} />
                  <span>Payment Pending (Unpaid)</span>
                </div>
              ) : (
                <div className="flex flex-col gap-1 text-[11px]">
                  {invoice.payments.map((p) => (
                    <div key={p.id} className="flex justify-between border-b border-dotted border-[#E4E9F2] py-1">
                      <span>{p.paymentDate ? p.paymentDate.slice(0, 10) : ''} • {p.paymentMethod}</span>
                      <strong>{currency} {p.amount.toLocaleString()}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex w-[280px] flex-col gap-1.5 text-[13px]">
              <div className="flex justify-between">
                <span className="text-[#6B778C]">Subtotal:</span>
                <strong>{currency} {invoice.subtotal.toLocaleString()}</strong>
              </div>

              {invoice.discount > 0 && (
                <div className="flex justify-between text-[#E35757]">
                  <span>Discount:</span>
                  <strong>- {currency} {invoice.discount.toLocaleString()}</strong>
                </div>
              )}

              <div className="flex justify-between border-t-2 border-[#152033] py-1.5 text-[16px] font-extrabold text-[#152033]">
                <span>Total Bill:</span>
                <span>{currency} {invoice.total.toLocaleString()}</span>
              </div>

              <div className="flex justify-between font-semibold text-[#197B4B]">
                <span>Amount Paid:</span>
                <span>{currency} {invoice.amountPaid.toLocaleString()}</span>
              </div>

              <div
                className={
                  invoice.balance > 0
                    ? 'flex justify-between border-t border-[#E4E9F2] pt-1 text-[14px] font-extrabold text-[#E35757]'
                    : 'flex justify-between border-t border-[#E4E9F2] pt-1 text-[14px] font-extrabold text-[#197B4B]'
                }
              >
                <span>Balance Due:</span>
                <span>{currency} {invoice.balance.toLocaleString()}</span>
              </div>
            </div>
          </div>

          <div className="perforated-cut-line">
            <Scissors size={13} />
            <span>CUT ALONG LINE - DETACH SERVICE STICKER BELOW</span>
          </div>

          <div className="windshield-sticker">
            <div className="sticker-brand">{stationName}</div>
            <div className="sticker-headline">{invoice.sticker?.headline || 'NEXT SERVICE DUE'}</div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Vehicle:</span>
              <strong className="text-primary">{invoice.sticker?.registrationNo || invoice.registrationNo}</strong>
            </div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Next Due Date:</span>
              <strong>{invoice.sticker?.dateFormatted}</strong>
            </div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Due Mileage:</span>
              <strong>{invoice.sticker?.mileageText}</strong>
            </div>
            <div className="sticker-footer">
              {invoice.sticker?.note || 'Keep this sticker on windshield'}
            </div>
          </div>
        </div>
      )}

      {/* MODE 2: 80mm POS THERMAL RECEIPT */}
      {printMode === 'pos' && (() => {
        const headerLines = splitStationHeader(stationName)
        const docTitle =
          invoice.paymentStatus === 'void'
            ? 'VOIDED INVOICE'
            : invoice.paymentStatus === 'unpaid' && (Number(invoice.amountPaid) || 0) === 0
              ? 'UNPAID INVOICE'
              : (Number(invoice.balance) || 0) > 0
                ? 'SERVICE INVOICE'
                : 'CASH / SERVICE RECEIPT'
        const mileageIn = Number(invoice.jobOdometer || invoice.vehicleMileage || 0)
        const paymentMethodsSummary = Array.from(
          new Set((invoice.payments || []).map((p) => p.paymentMethod).filter(Boolean))
        ).join(', ')
        const isHighContrastStatus = invoice.paymentStatus === 'unpaid' || invoice.paymentStatus === 'void'

        const partItems = (invoice.items || []).filter((i) => i.lineType === 'part')
        const serviceItems = (invoice.items || []).filter((i) => i.lineType !== 'part')
        const hasBothTypes = partItems.length > 0 && serviceItems.length > 0
        let runningIdx = 0

        const renderPosLineItem = (item) => {
          runningIdx += 1
          return (
            <div key={item.id} className="mb-1.5">
              <div className="font-bold">
                {runningIdx}. {cleanPosDescription(item.description)}
              </div>
              <div className="flex justify-between pl-2.5 text-[#333]">
                <span>
                  {item.qty} x {formatMoney(item.unitPrice)}
                </span>
                <strong>{formatMoney(item.lineTotal)}</strong>
              </div>
            </div>
          )
        }

        return (
          <div className="pos-receipt-paper print-target">
            <div className="mb-2.5 text-center">
              {headerLines.map((line, i) => (
                <div
                  key={i}
                  className={
                    i === 0
                      ? 'text-[15px] font-extrabold leading-tight tracking-[0.5px]'
                      : 'text-[13px] font-extrabold leading-tight tracking-[0.8px]'
                  }
                >
                  {line}
                </div>
              ))}
              <div className="mt-1 text-[11px]">{companyName}</div>
              <div className="text-[11px]">{stationAddress}</div>
              <div className="text-[11px]">Tel: {formatSriLankanPhone(stationPhone)}</div>
            </div>

            <div className="pos-divider" />
            <div className="my-1 text-center text-[12px] font-extrabold tracking-[0.5px]">{docTitle}</div>
            <div className="pos-divider" />

            <div className="text-[11px] leading-[1.5]">
              <div className="flex justify-between">
                <span>INVOICE NO:</span>
                <strong>{invoice.invoiceNo}</strong>
              </div>
              <div className="flex justify-between gap-2">
                <span>DATE:</span>
                <span className="text-right">{formatReceiptDateTime(invoice.issuedAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>JOB CARD:</span>
                <strong>{invoice.jobNo}</strong>
              </div>
              <div className="flex justify-between">
                <span>VEHICLE NO:</span>
                <strong>{invoice.registrationNo}</strong>
              </div>
              {mileageIn > 0 && (
                <div className="flex justify-between">
                  <span>MILEAGE IN:</span>
                  <span>{mileageIn.toLocaleString()} km</span>
                </div>
              )}
              <div className="flex justify-between gap-2">
                <span>CUSTOMER:</span>
                <span className="text-right">{toTitleCase(invoice.customerName)}</span>
              </div>
              {invoice.customerPhone && (
                <div className="flex justify-between">
                  <span>PHONE:</span>
                  <span>{formatSriLankanPhone(invoice.customerPhone)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>TECHNICIAN:</span>
                <span>{invoice.mechanicName || 'Workshop'}</span>
              </div>
            </div>

            <div className="pos-divider" />

            <div className="text-[11px]">
              <div className="mb-1 flex justify-between font-extrabold">
                <span>DESCRIPTION</span>
                <span>AMOUNT ({currency})</span>
              </div>

              {hasBothTypes ? (
                <>
                  <div className="mt-1 mb-1 text-[10px] font-bold tracking-[0.5px] text-[#333] uppercase">
                    Parts
                  </div>
                  {partItems.map(renderPosLineItem)}
                  <div className="mt-2 mb-1 text-[10px] font-bold tracking-[0.5px] text-[#333] uppercase">
                    Labour / Services
                  </div>
                  {serviceItems.map(renderPosLineItem)}
                </>
              ) : (
                (invoice.items || []).map(renderPosLineItem)
              )}
            </div>

            <div className="pos-divider" />

            <div className="text-[11px] leading-[1.6]">
              <div className="flex justify-between">
                <span>SUBTOTAL:</span>
                <strong>{currency} {formatMoney(invoice.subtotal)}</strong>
              </div>
              {invoice.discount > 0 && (
                <div className="flex justify-between">
                  <span>DISCOUNT:</span>
                  <strong>- {currency} {formatMoney(invoice.discount)}</strong>
                </div>
              )}
              <div className="my-1.5 flex justify-between border-y-2 border-solid border-black py-1.5 text-[14px] font-extrabold">
                <span>GRAND TOTAL:</span>
                <span>{currency} {formatMoney(invoice.total)}</span>
              </div>
              <div className="flex justify-between">
                <span>AMOUNT PAID:</span>
                <strong>{currency} {formatMoney(invoice.amountPaid)}</strong>
              </div>
              {invoice.amountPaid > 0 && paymentMethodsSummary && (
                <div className="flex justify-between gap-2">
                  <span>PAYMENT METHOD:</span>
                  <span className="text-right font-semibold">{paymentMethodsSummary}</span>
                </div>
              )}
              <div className="flex justify-between font-extrabold">
                <span>BALANCE DUE:</span>
                <span>{currency} {formatMoney(invoice.balance)}</span>
              </div>
              <div className="mt-0.5 flex items-center justify-between">
                <span>STATUS:</span>
                {isHighContrastStatus ? (
                  <span className="pos-status-badge">{invoice.paymentStatus.replace('_', ' ')}</span>
                ) : (
                  <strong className="uppercase">{invoice.paymentStatus.replace('_', ' ')}</strong>
                )}
              </div>
            </div>

            {invoice.payments && invoice.payments.length > 0 && (
              <>
                <div className="pos-divider" />
                <div className="text-[10px]">
                  <div className="mb-0.5 font-bold">PAYMENTS RECEIVED:</div>
                  {invoice.payments.map((p) => (
                    <div key={p.id} className="flex justify-between">
                      <span>{formatReceiptDateOnly(p.paymentDate)} ({p.paymentMethod})</span>
                      <span>{currency} {formatMoney(p.amount)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}

            <div className="pos-divider" />

            <div className="my-2 border border-dashed border-black p-1.5 text-center text-[10px]">
              <div className="font-extrabold">NEXT SERVICE REMINDER</div>
              <div>Due Date: <strong>{formatReceiptDateOnly(invoice.sticker?.dateFormatted)}</strong></div>
              <div>Due Mileage: <strong>{invoice.sticker?.mileageText}</strong></div>
            </div>

            <div className="mt-2 text-center text-[10px]">
              <div className="mb-1 text-[9px] text-[#333]">Please retain this receipt for warranty claims.</div>
              <div className="font-bold">THANK YOU FOR CHOOSING OMEGA ENGINEERS!</div>
              <div>Drive Safely • Come Again</div>
            </div>
          </div>
        )
      })()}

      {/* MODE 3: WINDSHIELD SERVICE STICKER ONLY */}
      {printMode === 'sticker' && (
        <div className="print-target p-6">
          <div className="windshield-sticker">
            <div className="sticker-brand">{stationName}</div>
            <div className="sticker-headline">{invoice.sticker?.headline || 'NEXT SERVICE DUE'}</div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Vehicle:</span>
              <strong className="text-primary">{invoice.sticker?.registrationNo || invoice.registrationNo}</strong>
            </div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Next Due Date:</span>
              <strong>{invoice.sticker?.dateFormatted}</strong>
            </div>
            <div className="sticker-row">
              <span className="text-[#6B778C]">Due Mileage:</span>
              <strong>{invoice.sticker?.mileageText}</strong>
            </div>
            <div className="sticker-footer">
              {invoice.sticker?.note || 'Keep this sticker on windshield'}
            </div>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {isPaymentModalOpen && (
        <Modal
          isOpen={true}
          title={`Record Payment for ${invoice.invoiceNo}`}
          onClose={() => setIsPaymentModalOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsPaymentModalOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleRecordPayment} disabled={isSubmitting}>
                {isSubmitting ? 'Recording...' : 'Record Payment Receipt'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}

          <div className="mb-4 rounded-[10px] bg-background px-4 py-3 text-[13px]">
            <div className="mb-1 flex justify-between">
              <span>Total Invoice Amount:</span>
              <strong>{currency} {invoice.total.toLocaleString()}</strong>
            </div>
            <div className="mb-1 flex justify-between">
              <span>Previously Paid:</span>
              <strong className="text-success-foreground">{currency} {invoice.amountPaid.toLocaleString()}</strong>
            </div>
            <div className="flex justify-between font-extrabold text-danger">
              <span>Remaining Balance:</span>
              <span>{currency} {invoice.balance.toLocaleString()}</span>
            </div>
          </div>

          <form onSubmit={handleRecordPayment} className="space-y-4">
            <div>
              <Label required>Payment Amount ({currency})</Label>
              <Input
                type="number"
                step="any"
                value={paymentForm.amount}
                onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })}
                placeholder="Enter amount paid"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Payment Method</Label>
                <Select
                  value={paymentForm.paymentMethod}
                  onValueChange={(val) => setPaymentForm({ ...paymentForm, paymentMethod: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((pm) => (
                      <SelectItem key={pm} value={pm}>{pm}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Reference / Transaction No.</Label>
                <Input
                  type="text"
                  value={paymentForm.referenceNo}
                  onChange={(e) => setPaymentForm({ ...paymentForm, referenceNo: e.target.value })}
                  placeholder="e.g. Card slip no, Txn ID"
                />
              </div>
            </div>

            <div>
              <Label>Notes (Optional)</Label>
              <Input
                type="text"
                value={paymentForm.notes}
                onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                placeholder="Additional notes"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
