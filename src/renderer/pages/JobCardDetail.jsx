import React, { useEffect, useState } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  Plus,
  Trash2,
  Phone,
  AlertTriangle,
  Package,
  Layers
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { useConfirm } from '../components/ConfirmProvider'
import { canAccessModule } from '../utils/permissions'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert } from '@/components/ui/alert'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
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
import { cn } from '@/lib/utils'

const PAYMENT_METHODS = ['Cash', 'Credit / Debit Card', 'Bank Transfer', 'Cheque']

export const JobCardDetail = ({ jobId, onBack, onNavigateToInvoice, currentUser = null }) => {
  const confirm = useConfirm()
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mechanics, setMechanics] = useState([])
  const [inventoryItems, setInventoryItems] = useState([])
  const [customerView, setCustomerView] = useState(false)
  const [activeUser, setActiveUser] = useState(currentUser)

  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false)
  const [isAddPartOpen, setIsAddPartOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [isGenerateInvoiceOpen, setIsGenerateInvoiceOpen] = useState(false)

  const [taskForm, setTaskForm] = useState({ description: '', serviceCharge: '', note: '' })
  const [partForm, setPartForm] = useState({ inventoryItemId: '', qty: '1', sellingPriceOverride: '' })
  const [selectedItemBatches, setSelectedItemBatches] = useState([])
  const [cancellationReason, setCancellationReason] = useState('')
  const [invoiceDiscount, setInvoiceDiscount] = useState('0')
  const [closePaymentMode, setClosePaymentMode] = useState('unpaid')
  const [closePaymentAmount, setClosePaymentAmount] = useState('')
  const [closePaymentMethod, setClosePaymentMethod] = useState('Cash')
  const [closePaymentRef, setClosePaymentRef] = useState('')

  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    if (!activeUser && window.omega?.auth?.getCurrentUser) {
      window.omega.auth.getCurrentUser().then(setActiveUser).catch(() => {})
    }
  }, [activeUser])

  const loadJob = async () => {
    try {
      setLoading(true)
      const [jobData, mechs, items] = await Promise.all([
        window.omega.jobs.get(jobId),
        window.omega.mechanics.list(),
        window.omega.inventory.list()
      ])
      const activeItems = items.filter((i) => i.isActive === 1)
      setJob(jobData)
      setMechanics(mechs.filter((m) => m.isActive === 1))
      setInventoryItems(activeItems)
      if (activeItems.length > 0) {
        const defaultItem = activeItems.find((i) => (i.totalStock || 0) > 0) || activeItems[0]
        setPartForm((prev) => ({
          ...prev,
          inventoryItemId: String(defaultItem.id),
          sellingPriceOverride: defaultItem.currentSellingPrice
        }))
      }
    } catch (err) {
      console.error('Failed to load job details:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadJob()
  }, [jobId])

  useEffect(() => {
    if (isAddPartOpen && partForm.inventoryItemId) {
      window.omega.inventory.get(partForm.inventoryItemId)
        .then((item) => {
          if (item && item.batches) {
            const active = item.batches
              .filter((b) => (b.remainingQty || 0) > 0)
              .sort((a, b) => {
                if (a.receivedAt < b.receivedAt) return -1
                if (a.receivedAt > b.receivedAt) return 1
                return a.id - b.id
              })
            setSelectedItemBatches(active)
          } else {
            setSelectedItemBatches([])
          }
        })
        .catch(() => setSelectedItemBatches([]))
    }
  }, [isAddPartOpen, partForm.inventoryItemId])

  const openGenerateInvoiceModal = () => {
    setFormError('')
    setInvoiceDiscount('0')
    setClosePaymentMode('unpaid')
    setClosePaymentAmount('')
    setClosePaymentMethod('Cash')
    setClosePaymentRef('')
    setIsGenerateInvoiceOpen(true)
  }

  const handleStatusChange = async (newStatus) => {
    if (newStatus === 'cancelled') {
      setFormError('')
      setCancellationReason('')
      setIsCancelModalOpen(true)
      return
    }

    try {
      const updated = await window.omega.jobs.updateStatus(job.id, newStatus)
      await loadJob()
      toast.success(`Job status updated to ${newStatus.replace(/_/g, ' ')}.`)
      if (
        newStatus === 'completed' &&
        (!updated || !updated.invoiceId) &&
        canAccessModule(activeUser?.role, 'invoices')
      ) {
        openGenerateInvoiceModal()
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update status.')
    }
  }

  const handleConfirmCancel = async (e) => {
    e.preventDefault()
    if (!cancellationReason.trim()) {
      setFormError('Please enter a reason for cancelling this job card.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.jobs.updateStatus(job.id, 'cancelled', cancellationReason.trim())
      setIsCancelModalOpen(false)
      toast.success('Job card cancelled.')
      loadJob()
    } catch (err) {
      setFormError(err.message || 'Failed to cancel job card.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleAssignMechanic = async (mechanicId) => {
    try {
      await window.omega.jobs.assignMechanic(job.id, mechanicId ? parseInt(mechanicId, 10) : null)
      toast.success(mechanicId ? 'Technician assigned.' : 'Technician unassigned.')
      loadJob()
    } catch (err) {
      toast.error(err.message || 'Failed to assign mechanic.')
    }
  }

  const handleAddTask = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!taskForm.description.trim()) {
      setFormError('Task description is required.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.jobs.addTask(job.id, {
        description: taskForm.description.trim(),
        serviceCharge: parseFloat(taskForm.serviceCharge) || 0,
        note: taskForm.note.trim()
      })
      setIsAddTaskOpen(false)
      setTaskForm({ description: '', serviceCharge: '', note: '' })
      toast.success('Service task added.')
      loadJob()
    } catch (err) {
      setFormError(err.message || 'Failed to add task.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleToggleTaskStatus = async (taskId, currentStatus) => {
    const nextStatus = currentStatus === 'completed' ? 'pending' : 'completed'
    try {
      await window.omega.jobs.updateTask(taskId, { status: nextStatus })
      loadJob()
    } catch (err) {
      toast.error(err.message || 'Failed to update task status.')
    }
  }

  const handleDeleteTask = async (taskId) => {
    const ok = await confirm({
      title: 'Delete Task',
      description: 'Are you sure you want to delete this service task?',
      confirmText: 'Delete Task',
      variant: 'destructive'
    })
    if (!ok) return
    try {
      await window.omega.jobs.deleteTask(taskId)
      toast.success('Task deleted.')
      loadJob()
    } catch (err) {
      toast.error(err.message || 'Failed to delete task.')
    }
  }

  const handleAddPart = async (e) => {
    e.preventDefault()
    setFormError('')
    const qty = parseFloat(partForm.qty)
    if (!partForm.inventoryItemId || isNaN(qty) || qty <= 0) {
      setFormError('Please select an item and enter a valid quantity.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.jobs.addPart(job.id, {
        inventoryItemId: parseInt(partForm.inventoryItemId, 10),
        qty,
        sellingPriceOverride: partForm.sellingPriceOverride ? parseFloat(partForm.sellingPriceOverride) : null
      })
      setIsAddPartOpen(false)
      const defaultItem = inventoryItems.find((i) => (i.totalStock || 0) > 0) || inventoryItems[0]
      setPartForm({
        inventoryItemId: defaultItem?.id ? String(defaultItem.id) : '',
        qty: '1',
        sellingPriceOverride: defaultItem?.currentSellingPrice ?? ''
      })
      toast.success('Part deducted from stock via FIFO.')
      loadJob()
    } catch (err) {
      setFormError(err.message || 'Failed to consume stock batch for job.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRemovePart = async (jobPartId) => {
    const ok = await confirm({
      title: 'Return Part to Inventory',
      description: 'Remove this part from job card? Stock will be restored to the original inventory batch.',
      confirmText: 'Return Qty',
      variant: 'destructive'
    })
    if (!ok) return
    try {
      await window.omega.jobs.removePart(jobPartId)
      toast.success('Part returned to stock batch.')
      loadJob()
    } catch (err) {
      toast.error(err.message || 'Failed to remove part.')
    }
  }

  const handleGenerateInvoice = async () => {
    setFormError('')
    const discountVal = parseFloat(invoiceDiscount) || 0
    if (discountVal < 0 || discountVal > job.totalBill) {
      setFormError(`Discount must be between Rs. 0 and Rs. ${job.totalBill.toLocaleString()}.`)
      return
    }

    const grandTotal = Math.max(0, job.totalBill - discountVal)
    let payAmount = 0
    if (closePaymentMode === 'full') {
      payAmount = grandTotal
    } else if (closePaymentMode === 'partial') {
      payAmount = parseFloat(closePaymentAmount)
      if (isNaN(payAmount) || payAmount <= 0) {
        setFormError('Please enter a valid positive partial payment amount.')
        return
      }
      if (payAmount > grandTotal) {
        setFormError(`Payment amount cannot exceed Grand Total (Rs. ${grandTotal.toLocaleString()}).`)
        return
      }
    }

    try {
      setIsSubmitting(true)
      if (job.status !== 'completed') {
        await window.omega.jobs.updateStatus(job.id, 'completed')
      }
      const invoice = await window.omega.invoices.generateFromJob(job.id, {
        discount: discountVal,
        userId: activeUser?.id || null
      })

      if (payAmount > 0 && invoice?.id) {
        await window.omega.payments.record({
          invoiceId: invoice.id,
          amount: payAmount,
          paymentMethod: closePaymentMethod,
          referenceNo: closePaymentRef,
          userId: activeUser?.id || null
        })
      }

      setIsGenerateInvoiceOpen(false)
      toast.success('Invoice generated successfully.')
      onNavigateToInvoice(invoice.id)
    } catch (err) {
      setFormError(err.message || 'Failed to generate invoice.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading || !job) {
    return (
      <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
        <div className="space-y-4">
          <Skeleton className="h-10 w-64" />
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Skeleton className="h-44 w-full rounded-[14px]" />
            <Skeleton className="h-44 w-full rounded-[14px]" />
          </div>
          <Skeleton className="h-56 w-full rounded-[14px]" />
        </div>
      </div>
    )
  }

  const isJobLocked = job.status === 'completed' || job.status === 'cancelled' || Boolean(job.invoiceId)
  const canGenerateInvoice = canAccessModule(activeUser?.role, 'invoices')
  const canViewConfidential = !customerView && (activeUser?.role === 'admin_owner' || activeUser?.role === 'inventory_billing')

  const progressPercent = job.totalTasksCount > 0
    ? Math.round((job.completedTasksCount / job.totalTasksCount) * 100)
    : 0

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Top action header */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3.5">
        <div className="flex items-center gap-3.5">
          <Button size="sm" variant="secondary" onClick={onBack}>
            <ArrowLeft size={14} />
            <span>Back to Job Cards</span>
          </Button>
          <div>
            <div className="flex items-center gap-2.5">
              <h2 className="m-0 text-[20px] font-extrabold text-foreground">{job.jobNo}</h2>
              <Badge status={job.status} />
            </div>
            <div className="mt-0.5 text-[12px] text-muted-foreground">
              Opened: {job.openedAt ? job.openedAt.replace('T', ' ').slice(0, 16) : '—'}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {job.status !== 'cancelled' && (
            <Select value={job.status} onValueChange={handleStatusChange}>
              <SelectTrigger className="w-[195px] font-semibold">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pending">Status: Pending</SelectItem>
                <SelectItem value="in_progress">Status: In Progress</SelectItem>
                <SelectItem value="completed">Status: Completed</SelectItem>
                <SelectItem value="cancelled">Status: Cancelled</SelectItem>
              </SelectContent>
            </Select>
          )}
        </div>
      </div>

      {/* Cancellation Banner */}
      {job.status === 'cancelled' && (
        <Alert variant="destructive" className="mb-5 px-4.5 py-3.5">
          <div className="flex items-center gap-2 font-bold">
            <AlertTriangle size={18} />
            <span>This Job Card was Cancelled.</span>
          </div>
          {job.cancellationReason && <div className="mt-1">Reason: {job.cancellationReason}</div>}
          <div className="mt-1 text-[11px] opacity-85">
            Cancelled at: {job.cancelledAt ? job.cancelledAt.replace('T', ' ').slice(0, 16) : '—'}
          </div>
        </Alert>
      )}

      {/* Two Column Layout */}
      <div className="mb-5 grid grid-cols-1 gap-5 lg:grid-cols-[1.2fr_1fr]">
        {/* Customer & Vehicle Info */}
        <Card>
          <CardHeader>
            <CardTitle>Customer &amp; Vehicle Details</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3.5 text-[13px]">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">CUSTOMER</div>
                <div className="mt-0.5 text-[14px] font-bold">{job.customerName}</div>
                <div className="inline-flex items-center gap-1 text-[12px] text-muted-foreground">
                  <Phone size={12} />
                  <span>{job.customerPhone}</span>
                </div>
                {job.customerAltPhone && (
                  <div className="text-[12px] text-muted-foreground">Alt: {job.customerAltPhone}</div>
                )}
              </div>

              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">VEHICLE</div>
                <div className="mt-0.5 text-[15px] font-extrabold text-primary">
                  {job.registrationNo}
                </div>
                <div className="font-semibold">{job.vehicleMake} {job.vehicleModel}</div>
                {job.odometer && (
                  <div className="text-[12px] text-muted-foreground">
                    Odometer: {job.odometer.toLocaleString()} km
                  </div>
                )}
              </div>
            </div>

            <div className="mt-4 border-t border-border-subtle pt-3">
              <div className="text-[11px] font-semibold text-muted-foreground">COMPLAINT / SERVICE REQUEST</div>
              <p className="m-0 mt-1 text-[13px] font-medium leading-[1.4]">
                {job.complaint}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Mechanic Assignment Card */}
        <Card>
          <CardHeader>
            <CardTitle>Technician Assignment</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label>Assigned Mechanic</Label>
              <Select
                value={job.mechanicId ? String(job.mechanicId) : '__unassigned__'}
                onValueChange={(val) => handleAssignMechanic(val === '__unassigned__' ? '' : val)}
                disabled={job.status === 'cancelled'}
              >
                <SelectTrigger>
                  <SelectValue placeholder="-- Unassigned --" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__unassigned__">-- Unassigned --</SelectItem>
                  {mechanics.map((m) => (
                    <SelectItem key={m.id} value={String(m.id)}>
                      {m.name} ({m.specialty}) • {m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {job.mechanicName ? (
              <div className="rounded-[10px] border border-border bg-background p-3 text-[12px]">
                <div className="text-[13px] font-bold">{job.mechanicName}</div>
                <div className="font-semibold text-primary">{job.mechanicSpecialty}</div>
                {job.mechanicPhone && (
                  <div className="mt-0.5 inline-flex items-center gap-1 text-muted-foreground">
                    <Phone size={12} />
                    <span>{job.mechanicPhone}</span>
                  </div>
                )}
              </div>
            ) : (
              <Alert variant="warning" className="flex items-center gap-1.5">
                <AlertTriangle size={15} className="shrink-0" />
                <span>No mechanic assigned yet. Select from dropdown to assign.</span>
              </Alert>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Tasks & Progress Section */}
      <Card className="mb-5">
        <CardHeader>
          <div>
            <CardTitle>Job Tasks &amp; Service Items</CardTitle>
            <div className="mt-0.5 text-[12px] text-muted-foreground">
              {job.completedTasksCount} of {job.totalTasksCount} tasks completed ({progressPercent}%)
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setFormError('')
              setTaskForm({ description: '', serviceCharge: '', note: '' })
              setIsAddTaskOpen(true)
            }}
            disabled={isJobLocked}
          >
            <Plus size={14} />
            <span>Add Task</span>
          </Button>
        </CardHeader>
        <CardContent>
          {job.totalTasksCount > 0 && (
            <Progress
              value={progressPercent}
              className="mb-4 h-1.5 bg-border"
              indicatorClassName={progressPercent === 100 ? 'bg-success' : 'bg-primary'}
            />
          )}

          {job.tasks.length === 0 ? (
            <p className="m-0 py-2 text-[13px] text-muted-foreground">
              No tasks added yet. Click &quot;+ Add Task&quot; to list service operations.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">Done</TableHead>
                    <TableHead>Task Description</TableHead>
                    <TableHead>Service Labour Charge</TableHead>
                    <TableHead>Notes</TableHead>
                    <TableHead className="w-16">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {job.tasks.map((t) => (
                    <TableRow
                      key={t.id}
                      className={t.status === 'completed' ? 'bg-[#F9FDFB]' : undefined}
                    >
                      <TableCell>
                        <Checkbox
                          checked={t.status === 'completed'}
                          onCheckedChange={() => handleToggleTaskStatus(t.id, t.status)}
                          disabled={isJobLocked}
                        />
                      </TableCell>
                      <TableCell>
                        <span
                          className={cn(
                            'font-semibold',
                            t.status === 'completed' ? 'text-muted-foreground line-through' : 'text-foreground'
                          )}
                        >
                          {t.description}
                        </span>
                      </TableCell>
                      <TableCell className="font-bold">
                        Rs. {t.serviceCharge ? t.serviceCharge.toLocaleString() : '0.00'}
                      </TableCell>
                      <TableCell className="text-[12px] text-muted-foreground">{t.note || '—'}</TableCell>
                      <TableCell>
                        <Button
                          size="icon-sm"
                          variant="destructive"
                          className="h-6.5 w-6.5"
                          onClick={() => handleDeleteTask(t.id)}
                          disabled={isJobLocked}
                          title="Delete task"
                        >
                          <Trash2 size={12} />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Parts & Inventory Breakdown */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Parts &amp; Inventory Breakdown (FIFO Batch Tracking)</CardTitle>
            <div className="text-[12px] text-muted-foreground">
              Stock consumed snapshots batch cost for accurate COGS accounting.
            </div>
          </div>
          <Button
            size="sm"
            onClick={() => {
              setFormError('')
              setIsAddPartOpen(true)
            }}
            disabled={isJobLocked}
          >
            <Plus size={14} />
            <span>Consume Part (FIFO)</span>
          </Button>
        </CardHeader>
        <CardContent>
          {job.parts.length === 0 ? (
            <p className="m-0 py-2 text-[13px] text-muted-foreground">
              No spare parts consumed for this job card yet. Click &quot;+ Consume Part (FIFO)&quot; to deduct stock.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Part Description</TableHead>
                    <TableHead>Batch No</TableHead>
                    <TableHead>Qty</TableHead>
                    {canViewConfidential && <TableHead>FIFO Cost Price</TableHead>}
                    <TableHead>Selling Price</TableHead>
                    <TableHead>Line Total</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {job.parts.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell>
                        <div className="font-semibold">{p.itemName}</div>
                        <div className="text-[11px] text-muted-foreground">SKU: {p.itemSku}</div>
                      </TableCell>
                      <TableCell>
                        <span className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px]">
                          {p.batchNo}
                        </span>
                      </TableCell>
                      <TableCell className="font-bold">{p.qty}</TableCell>
                      {canViewConfidential && (
                        <TableCell className="text-muted-foreground">
                          Rs. {p.unitCostAtUse.toLocaleString()}
                        </TableCell>
                      )}
                      <TableCell className="font-semibold">
                        Rs. {p.sellingPriceAtUse.toLocaleString()}
                      </TableCell>
                      <TableCell className="font-bold">
                        Rs. {p.lineTotal.toLocaleString()}
                      </TableCell>
                      <TableCell>
                        <Button
                          size="xs"
                          variant="destructive"
                          onClick={() => handleRemovePart(p.id)}
                          disabled={isJobLocked}
                        >
                          Return Qty
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Cost Breakdown Summary Box */}
          <div className="mt-5 flex flex-wrap items-start justify-between gap-4 rounded-[10px] border border-border bg-background px-5 py-4">
            <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] font-semibold text-muted-foreground">
              <Checkbox
                checked={customerView}
                onCheckedChange={(checked) => setCustomerView(Boolean(checked))}
              />
              <span>Customer View (Hide Margins &amp; Batch Cost)</span>
            </label>

            <div className="flex w-[320px] flex-col gap-2 text-[13px]">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Service / Labour Total:</span>
                <strong>Rs. {job.serviceRevenue.toLocaleString()}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Parts Sales Total:</span>
                <strong>Rs. {job.partsSalesTotal.toLocaleString()}</strong>
              </div>
              {canViewConfidential && (
                <>
                  <div className="flex justify-between text-[12px] text-muted-foreground">
                    <span>Parts FIFO Batch Cost (COGS):</span>
                    <span>Rs. {job.partsCostTotal.toLocaleString()}</span>
                  </div>
                  <div className="flex justify-between text-[12px] font-semibold text-success-foreground">
                    <span>Gross Parts Margin:</span>
                    <span>Rs. {(job.partsSalesTotal - job.partsCostTotal).toLocaleString()}</span>
                  </div>
                </>
              )}
              <div className="flex justify-between border-t-2 border-border pt-2 text-[16px] font-extrabold text-primary">
                <span>Estimated Bill Total:</span>
                <span>Rs. {job.totalBill.toLocaleString()}</span>
              </div>

              {canGenerateInvoice && (
                <div className="mt-3 flex justify-end">
                  {job.invoiceId ? (
                    <Button variant="success" onClick={() => onNavigateToInvoice(job.invoiceId)}>
                      <span>View Invoice ({job.invoiceNo})</span>
                      <ArrowRight size={14} />
                    </Button>
                  ) : (
                    <Button onClick={openGenerateInvoiceModal} disabled={job.status === 'cancelled'}>
                      <span>Generate Bill &amp; Sticker</span>
                      <ArrowRight size={14} />
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Add Task Modal */}
      {isAddTaskOpen && (
        <Modal
          isOpen={true}
          title="Add Service Task"
          onClose={() => setIsAddTaskOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsAddTaskOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleAddTask} disabled={isSubmitting}>
                {isSubmitting ? 'Adding...' : 'Add Task'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleAddTask} className="space-y-4">
            <div>
              <Label required>Task Description</Label>
              <Input
                type="text"
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                placeholder="e.g. Brake pad inspection, Oil & filter change"
                required
                autoFocus
              />
            </div>
            <div>
              <Label>Service Labour Charge (Rs.)</Label>
              <Input
                type="number"
                value={taskForm.serviceCharge}
                onChange={(e) => setTaskForm({ ...taskForm, serviceCharge: e.target.value })}
                placeholder="e.g. 2500"
              />
            </div>
            <div>
              <Label>Technician Note (Optional)</Label>
              <Input
                type="text"
                value={taskForm.note}
                onChange={(e) => setTaskForm({ ...taskForm, note: e.target.value })}
                placeholder="Special notes or observations"
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Add Part (FIFO) Modal */}
      {isAddPartOpen && (
        <Modal
          isOpen={true}
          title="Consume Spare Part (FIFO Stock Deduction)"
          onClose={() => setIsAddPartOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsAddPartOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleAddPart} disabled={isSubmitting}>
                {isSubmitting ? 'Deducting Stock...' : 'Deduct & Add to Job'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleAddPart} className="space-y-4">
            <div>
              <Label required>Select Inventory Part</Label>
              <Select
                value={partForm.inventoryItemId ? String(partForm.inventoryItemId) : undefined}
                onValueChange={(val) => {
                  const item = inventoryItems.find((i) => String(i.id) === val)
                  setPartForm({
                    ...partForm,
                    inventoryItemId: val,
                    sellingPriceOverride: item ? item.currentSellingPrice : ''
                  })
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select inventory part..." />
                </SelectTrigger>
                <SelectContent>
                  {inventoryItems.map((item) => (
                    <SelectItem key={item.id} value={String(item.id)}>
                      {item.name} ({item.sku}) • In Stock: {item.totalStock} • Selling: Rs. {item.currentSellingPrice}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Quantity to Deduct</Label>
                <Input
                  type="number"
                  step="any"
                  value={partForm.qty}
                  onChange={(e) => setPartForm({ ...partForm, qty: e.target.value })}
                  placeholder="e.g. 1, 4, 0.5"
                  required
                />
              </div>
              <div>
                <Label>Selling Price per Unit (Rs.)</Label>
                <Input
                  type="number"
                  step="any"
                  value={partForm.sellingPriceOverride}
                  onChange={(e) => setPartForm({ ...partForm, sellingPriceOverride: e.target.value })}
                  placeholder="Selling price"
                />
              </div>
            </div>

            {(() => {
              const qtyNeeded = Math.max(0, parseFloat(partForm.qty) || 0)
              let remainingToDeduct = qtyNeeded
              const batchBreakdown = []
              for (const b of selectedItemBatches) {
                if (remainingToDeduct <= 0) break
                const take = Math.min(b.remainingQty || 0, remainingToDeduct)
                batchBreakdown.push({
                  batchNo: b.batchNo,
                  unitCost: b.unitCost,
                  deductQty: take,
                  remainingInBatch: b.remainingQty
                })
                remainingToDeduct -= take
              }

              if (batchBreakdown.length === 0) return null

              return (
                <div className="rounded-[8px] border border-border bg-background px-3.5 py-2.5 text-[12px]">
                  <div className="mb-1.5 flex items-center justify-between font-bold text-foreground">
                    <div className="inline-flex items-center gap-1.5">
                      <Package size={14} />
                      <span>FIFO Batch Allocation Preview</span>
                    </div>
                    {batchBreakdown.length > 1 && (
                      <span className="text-[11px] font-semibold text-warning-foreground">
                        Multi-Batch Split ({batchBreakdown.length} batches)
                      </span>
                    )}
                  </div>
                  <div className="flex flex-col gap-1">
                    {batchBreakdown.map((b, idx) => (
                      <div
                        key={b.batchNo || idx}
                        className={cn(
                          'flex justify-between py-0.5',
                          idx < batchBreakdown.length - 1 && 'border-b border-dashed border-border-subtle'
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <Layers size={13} className={idx === 0 ? 'text-success' : 'text-primary'} />
                          <span>{idx === 0 ? 'Oldest Batch' : 'Next Batch'} <strong>#{b.batchNo}</strong></span>
                          <span className="text-muted-foreground">
                            ({b.remainingInBatch} in stock{canViewConfidential ? ` @ Rs. ${b.unitCost?.toLocaleString()}` : ''})
                          </span>
                        </span>
                        <span className="font-bold text-primary">
                          Deduct: {b.deductQty} unit{b.deductQty === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {remainingToDeduct > 0 && (
                    <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-danger-foreground">
                      <AlertTriangle size={13} />
                      <span>Shortfall: Insufficient stock (short by {remainingToDeduct} units).</span>
                    </div>
                  )}
                </div>
              )
            })()}
          </form>
        </Modal>
      )}

      {/* Cancel Job Modal */}
      {isCancelModalOpen && (
        <Modal
          isOpen={true}
          title="Cancel Job Card"
          onClose={() => setIsCancelModalOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsCancelModalOpen(false)} disabled={isSubmitting}>
                Keep Job Active
              </Button>
              <Button variant="destructive" onClick={handleConfirmCancel} disabled={isSubmitting}>
                {isSubmitting ? 'Cancelling...' : 'Confirm Job Cancellation'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <div>
            <Label required>Reason for Cancellation</Label>
            <Textarea
              rows={3}
              value={cancellationReason}
              onChange={(e) => setCancellationReason(e.target.value)}
              placeholder="e.g. Customer decided not to proceed, Parts unavailable, Duplicate job card"
              required
              autoFocus
            />
          </div>
        </Modal>
      )}

      {/* Generate Invoice Modal */}
      {isGenerateInvoiceOpen && (
        <Modal
          isOpen={true}
          title={`Generate Bill / Invoice for ${job.jobNo}`}
          autoFocusContent={false}
          onClose={() => setIsGenerateInvoiceOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsGenerateInvoiceOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleGenerateInvoice} disabled={isSubmitting}>
                <span>{isSubmitting ? 'Generating...' : 'Generate Invoice & Service Sticker'}</span>
                {!isSubmitting && <ArrowRight size={14} />}
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            {formError && <Alert variant="destructive">{formError}</Alert>}
            <p className="m-0 text-[13px] text-muted-foreground">
              This will snapshot all {job.tasks.length} service task items and {job.parts.length} part usage lines into an official customer invoice with an attached windshield reminder sticker.
            </p>
            <div>
              <Label>Discount Amount (Rs.)</Label>
              <Input
                type="number"
                min="0"
                step="any"
                value={invoiceDiscount}
                onChange={(e) => setInvoiceDiscount(e.target.value)}
                placeholder="Optional discount"
              />
            </div>

            <div className="rounded-[10px] bg-background p-3.5 text-[13px]">
              <div className="mb-1.5 flex justify-between">
                <span>Subtotal:</span>
                <strong>Rs. {job.totalBill.toLocaleString()}</strong>
              </div>
              <div className="mb-1.5 flex justify-between">
                <span>Discount:</span>
                <strong className="text-danger">
                  Rs. {(parseFloat(invoiceDiscount) || 0).toLocaleString()}
                </strong>
              </div>
              <div className="flex justify-between border-t border-border pt-2 text-[15px] font-extrabold text-primary">
                <span>Grand Total:</span>
                <span>
                  Rs. {Math.max(0, job.totalBill - (parseFloat(invoiceDiscount) || 0)).toLocaleString()}
                </span>
              </div>
            </div>

            <div className="space-y-3 rounded-[10px] border border-border bg-[#FAFBFD] p-3.5">
              <div className="text-[12px] font-bold text-foreground">
                Collect Payment Now (Optional)
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <Label>Payment Status</Label>
                  <Select value={closePaymentMode} onValueChange={setClosePaymentMode}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="unpaid">Leave Unpaid (Pay Later)</SelectItem>
                      <SelectItem value="full">Collect Full Payment Now</SelectItem>
                      <SelectItem value="partial">Collect Partial Payment</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {closePaymentMode !== 'unpaid' && (
                  <div>
                    <Label>Payment Method</Label>
                    <Select value={closePaymentMethod} onValueChange={setClosePaymentMethod}>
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
                )}
              </div>

              {closePaymentMode !== 'unpaid' && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {closePaymentMode === 'partial' && (
                    <div>
                      <Label required>Amount Paid (Rs.)</Label>
                      <Input
                        type="number"
                        step="any"
                        value={closePaymentAmount}
                        onChange={(e) => setClosePaymentAmount(e.target.value)}
                        placeholder="Enter partial amount"
                      />
                    </div>
                  )}
                  <div>
                    <Label>Reference No. (Optional)</Label>
                    <Input
                      type="text"
                      value={closePaymentRef}
                      onChange={(e) => setClosePaymentRef(e.target.value)}
                      placeholder="Card slip / Transfer ref"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
