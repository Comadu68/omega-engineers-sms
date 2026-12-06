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
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { canAccessModule } from '../utils/permissions'

export const JobCardDetail = ({ jobId, onBack, onNavigateToInvoice, currentUser = null }) => {
  const [job, setJob] = useState(null)
  const [loading, setLoading] = useState(true)
  const [mechanics, setMechanics] = useState([])
  const [inventoryItems, setInventoryItems] = useState([])
  const [customerView, setCustomerView] = useState(false)
  const [activeUser, setActiveUser] = useState(currentUser)

  // Modal states
  const [isAddTaskOpen, setIsAddTaskOpen] = useState(false)
  const [isAddPartOpen, setIsAddPartOpen] = useState(false)
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false)
  const [isGenerateInvoiceOpen, setIsGenerateInvoiceOpen] = useState(false)

  // Forms
  const [taskForm, setTaskForm] = useState({ description: '', serviceCharge: '', note: '' })
  const [partForm, setPartForm] = useState({ inventoryItemId: '', qty: '1', sellingPriceOverride: '' })
  const [selectedItemBatches, setSelectedItemBatches] = useState([])
  const [cancellationReason, setCancellationReason] = useState('')
  const [invoiceDiscount, setInvoiceDiscount] = useState('0')
  const [closePaymentMode, setClosePaymentMode] = useState('unpaid') // 'unpaid', 'full', 'partial'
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
          inventoryItemId: defaultItem.id,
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
      // Feature WW-F1: Auto-prompt invoice creation modal when job transitions to completed
      if (
        newStatus === 'completed' &&
        (!updated || !updated.invoiceId) &&
        canAccessModule(activeUser?.role, 'invoices')
      ) {
        openGenerateInvoiceModal()
      }
    } catch (err) {
      alert(err.message || 'Failed to update status.')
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
      loadJob()
    } catch (err) {
      alert(err.message || 'Failed to assign mechanic.')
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
      alert(err.message || 'Failed to update task status.')
    }
  }

  const handleDeleteTask = async (taskId) => {
    if (window.confirm('Delete this task?')) {
      try {
        await window.omega.jobs.deleteTask(taskId)
        loadJob()
      } catch (err) {
        alert(err.message || 'Failed to delete task.')
      }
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
        inventoryItemId: defaultItem?.id || '',
        qty: '1',
        sellingPriceOverride: defaultItem?.currentSellingPrice ?? ''
      })
      loadJob()
    } catch (err) {
      setFormError(err.message || 'Failed to consume stock batch for job.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleRemovePart = async (jobPartId) => {
    if (window.confirm('Remove this part from job card? Stock will be restored to inventory batch.')) {
      try {
        await window.omega.jobs.removePart(jobPartId)
        loadJob()
      } catch (err) {
        alert(err.message || 'Failed to remove part.')
      }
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
      // Enforce completed-before-invoicing backend rule (c1dc490) seamlessly during 1-click close & bill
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
      onNavigateToInvoice(invoice.id)
    } catch (err) {
      setFormError(err.message || 'Failed to generate invoice.')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (loading || !job) {
    return (
      <div className="content-scrollable" style={{ textAlign: 'center', padding: '60px' }}>
        <p style={{ color: 'var(--text-muted)' }}>Loading Job Card...</p>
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
    <div className="content-scrollable">
      {/* Top action header */}
      <div className="toolbar" style={{ marginBottom: '20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onBack}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <ArrowLeft size={14} />
            <span>Back to Job Cards</span>
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 800 }}>{job.jobNo}</h2>
              <Badge status={job.status} />
            </div>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              Opened: {job.openedAt ? job.openedAt.replace('T', ' ').slice(0, 16) : '—'}
            </div>
          </div>
        </div>

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: '10px' }}>
          {job.status !== 'cancelled' && (
            <select
              className="form-select"
              style={{ width: 'auto', fontWeight: 600 }}
              value={job.status}
              onChange={(e) => handleStatusChange(e.target.value)}
            >
              <option value="pending">Status: Pending</option>
              <option value="in_progress">Status: In Progress</option>
              <option value="completed">Status: Completed</option>
              <option value="cancelled">Status: Cancelled</option>
            </select>
          )}

          {canGenerateInvoice && job.invoiceId ? (
            <button
              type="button"
              className="btn btn-success"
              onClick={() => onNavigateToInvoice(job.invoiceId)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>View Invoice ({job.invoiceNo})</span>
              <ArrowRight size={14} />
            </button>
          ) : canGenerateInvoice ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={openGenerateInvoiceModal}
              disabled={job.status === 'cancelled'}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <span>Generate Bill &amp; Sticker</span>
              <ArrowRight size={14} />
            </button>
          ) : null}
        </div>
      </div>

      {/* Cancellation Banner */}
      {job.status === 'cancelled' && (
        <div
          style={{
            background: 'var(--danger-bg)',
            border: '1px solid rgba(227, 87, 87, 0.3)',
            borderRadius: 'var(--radius-md)',
            padding: '14px 18px',
            marginBottom: '20px',
            color: 'var(--danger-text)'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <AlertTriangle size={18} />
            <strong>This Job Card was Cancelled.</strong>
          </div>
          {job.cancellationReason && <div style={{ marginTop: '4px' }}>Reason: {job.cancellationReason}</div>}
          <div style={{ fontSize: '11px', marginTop: '4px', opacity: 0.85 }}>
            Cancelled at: {job.cancelledAt ? job.cancelledAt.replace('T', ' ').slice(0, 16) : '—'}
          </div>
        </div>
      )}

      {/* Two Column Layout */}
      <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', marginBottom: '20px' }}>
        {/* Customer & Vehicle Info */}
        <div className="card" style={{ margin: 0 }}>
          <div className="card-header">
            <h3 className="card-title">Customer &amp; Vehicle Details</h3>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', fontSize: '13px' }}>
            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>CUSTOMER</div>
              <div style={{ fontWeight: 700, fontSize: '14px', marginTop: '2px' }}>{job.customerName}</div>
              <div style={{ color: 'var(--text-muted)', fontSize: '12px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                <Phone size={12} />
                <span>{job.customerPhone}</span>
              </div>
              {job.customerAltPhone && <div style={{ color: 'var(--text-muted)', fontSize: '12px' }}>Alt: {job.customerAltPhone}</div>}
            </div>

            <div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>VEHICLE</div>
              <div style={{ fontWeight: 800, fontSize: '15px', color: 'var(--primary)', marginTop: '2px' }}>
                {job.registrationNo}
              </div>
              <div style={{ fontWeight: 600 }}>{job.vehicleMake} {job.vehicleModel}</div>
              {job.odometer && (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Odometer: {job.odometer.toLocaleString()} km
                </div>
              )}
            </div>
          </div>

          <div style={{ marginTop: '16px', paddingTop: '12px', borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>COMPLAINT / SERVICE REQUEST</div>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', lineHeight: '1.4', fontWeight: 500 }}>
              {job.complaint}
            </p>
          </div>
        </div>

        {/* Mechanic Assignment Card */}
        <div className="card" style={{ margin: 0 }}>
          <div className="card-header">
            <h3 className="card-title">Technician Assignment</h3>
          </div>
          <div className="form-group">
            <label className="form-label">Assigned Mechanic</label>
            <select
              className="form-select"
              value={job.mechanicId || ''}
              onChange={(e) => handleAssignMechanic(e.target.value)}
              disabled={job.status === 'cancelled'}
            >
              <option value="">-- Unassigned --</option>
              {mechanics.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.specialty}) • {m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}
                </option>
              ))}
            </select>
          </div>

          {job.mechanicName ? (
            <div style={{ padding: '12px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '12px' }}>
              <div style={{ fontWeight: 700, fontSize: '13px' }}>{job.mechanicName}</div>
              <div style={{ color: 'var(--primary)', fontWeight: 600 }}>{job.mechanicSpecialty}</div>
              {job.mechanicPhone && (
                <div style={{ color: 'var(--text-muted)', marginTop: '2px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Phone size={12} />
                  <span>{job.mechanicPhone}</span>
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '12px', background: '#FEF6EC', borderRadius: 'var(--radius-md)', color: 'var(--warning-text)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <AlertTriangle size={15} />
              <span>No mechanic assigned yet. Select from dropdown to assign.</span>
            </div>
          )}
        </div>
      </div>

      {/* Tasks & Progress Section */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Job Tasks &amp; Service Items</h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
              {job.completedTasksCount} of {job.totalTasksCount} tasks completed ({progressPercent}%)
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setFormError('')
              setTaskForm({ description: '', serviceCharge: '', note: '' })
              setIsAddTaskOpen(true)
            }}
            disabled={isJobLocked}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} />
            <span>Add Task</span>
          </button>
        </div>

        {/* Progress Bar */}
        {job.totalTasksCount > 0 && (
          <div style={{ width: '100%', height: '6px', background: 'var(--border-color)', borderRadius: '3px', marginBottom: '16px', overflow: 'hidden' }}>
            <div
              style={{
                width: `${progressPercent}%`,
                height: '100%',
                background: progressPercent === 100 ? 'var(--success)' : 'var(--primary)',
                transition: 'width 0.3s ease'
              }}
            />
          </div>
        )}

        {job.tasks.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px', padding: '10px 0' }}>
            No tasks added yet. Click "+ Add Task" to list service operations.
          </p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th style={{ width: '40px' }}>Done</th>
                <th>Task Description</th>
                <th>Service Labour Charge</th>
                <th>Notes</th>
                <th style={{ width: '60px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {job.tasks.map((t) => (
                <tr key={t.id} style={{ background: t.status === 'completed' ? '#F9FDFB' : 'transparent' }}>
                  <td>
                    <input
                      type="checkbox"
                      checked={t.status === 'completed'}
                      onChange={() => handleToggleTaskStatus(t.id, t.status)}
                      style={{ width: '16px', height: '16px', cursor: 'pointer' }}
                      disabled={isJobLocked}
                    />
                  </td>
                  <td>
                    <span style={{ fontWeight: 600, textDecoration: t.status === 'completed' ? 'line-through' : 'none', color: t.status === 'completed' ? 'var(--text-muted)' : 'var(--text-main)' }}>
                      {t.description}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700 }}>
                    Rs. {t.serviceCharge ? t.serviceCharge.toLocaleString() : '0.00'}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>{t.note || '—'}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ padding: '3px 6px', fontSize: '10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      onClick={() => handleDeleteTask(t.id)}
                      disabled={isJobLocked}
                      title="Delete task"
                    >
                      <Trash2 size={12} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Combined Cost & Inventory Breakdown Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3 className="card-title">Parts &amp; Inventory Breakdown (FIFO Batch Tracking)</h3>
            <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Stock consumed snapshots batch cost for accurate COGS accounting.
            </div>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => {
              setFormError('')
              setIsAddPartOpen(true)
            }}
            disabled={isJobLocked}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={14} />
            <span>Consume Part (FIFO)</span>
          </button>
        </div>

        {job.parts.length === 0 ? (
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px', padding: '10px 0' }}>
            No spare parts consumed for this job card yet. Click "+ Consume Part (FIFO)" to deduct stock.
          </p>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Part Description</th>
                <th>Batch No</th>
                <th>Qty</th>
                {canViewConfidential && <th>FIFO Cost Price</th>}
                <th>Selling Price</th>
                <th>Line Total</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {job.parts.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ fontWeight: 600 }}>{p.itemName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>SKU: {p.itemSku}</div>
                  </td>
                  <td>
                    <span style={{ fontSize: '11px', background: 'var(--bg-main)', padding: '2px 6px', borderRadius: '4px', border: '1px solid var(--border-color)' }}>
                      {p.batchNo}
                    </span>
                  </td>
                  <td style={{ fontWeight: 700 }}>{p.qty}</td>
                  {canViewConfidential && (
                    <td style={{ color: 'var(--text-muted)' }}>Rs. {p.unitCostAtUse.toLocaleString()}</td>
                  )}
                  <td style={{ fontWeight: 600 }}>Rs. {p.sellingPriceAtUse.toLocaleString()}</td>
                  <td style={{ fontWeight: 700 }}>Rs. {p.lineTotal.toLocaleString()}</td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ padding: '2px 6px', fontSize: '10px' }}
                      onClick={() => handleRemovePart(p.id)}
                      disabled={isJobLocked}
                    >
                      Return Qty
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Cost Breakdown Summary Box */}
        <div
          style={{
            marginTop: '20px',
            padding: '16px 20px',
            background: 'var(--bg-main)',
            borderRadius: 'var(--radius-md)',
            border: '1px solid var(--border-color)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start'
          }}
        >
          {/* Customer View Toggle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={customerView}
                onChange={(e) => setCustomerView(e.target.checked)}
                style={{ cursor: 'pointer' }}
              />
              <span>Customer View (Hide Margins &amp; Batch Cost)</span>
            </label>
          </div>

          <div style={{ width: '320px', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Service / Labour Total:</span>
              <strong>Rs. {job.serviceRevenue.toLocaleString()}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Parts Sales Total:</span>
              <strong>Rs. {job.partsSalesTotal.toLocaleString()}</strong>
            </div>
            {canViewConfidential && (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-muted)', fontSize: '12px' }}>
                  <span>Parts FIFO Batch Cost (COGS):</span>
                  <span>Rs. {job.partsCostTotal.toLocaleString()}</span>
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--success-text)', fontSize: '12px', fontWeight: 600 }}>
                  <span>Gross Parts Margin:</span>
                  <span>Rs. {(job.partsSalesTotal - job.partsCostTotal).toLocaleString()}</span>
                </div>
              </>
            )}
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                fontSize: '16px',
                fontWeight: 800,
                color: 'var(--primary)',
                paddingTop: '8px',
                borderTop: '2px solid var(--border-color)'
              }}
            >
              <span>Estimated Bill Total:</span>
              <span>Rs. {job.totalBill.toLocaleString()}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Add Task Modal */}
      {isAddTaskOpen && (
        <Modal
          isOpen={true}
          title="Add Service Task"
          onClose={() => setIsAddTaskOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAddTaskOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAddTask}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Adding...' : 'Add Task'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleAddTask}>
            <div className="form-group">
              <label className="form-label">Task Description <span className="req">*</span></label>
              <input
                type="text"
                className="form-input"
                value={taskForm.description}
                onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                placeholder="e.g. Brake pad inspection, Oil & filter change"
                required
                autoFocus
              />
            </div>
            <div className="form-group">
              <label className="form-label">Service Labour Charge (Rs.)</label>
              <input
                type="number"
                className="form-input"
                value={taskForm.serviceCharge}
                onChange={(e) => setTaskForm({ ...taskForm, serviceCharge: e.target.value })}
                placeholder="e.g. 2500"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Technician Note (Optional)</label>
              <input
                type="text"
                className="form-input"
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAddPartOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAddPart}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Deducting Stock...' : 'Deduct & Add to Job'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleAddPart}>
            <div className="form-group">
              <label className="form-label">Select Inventory Part <span className="req">*</span></label>
              <select
                className="form-select"
                value={partForm.inventoryItemId}
                onChange={(e) => {
                  const item = inventoryItems.find((i) => String(i.id) === e.target.value)
                  setPartForm({
                    ...partForm,
                    inventoryItemId: e.target.value,
                    sellingPriceOverride: item ? item.currentSellingPrice : ''
                  })
                }}
                required
              >
                {inventoryItems.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} ({item.sku}) • In Stock: {item.totalStock} • Selling: Rs. {item.currentSellingPrice}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Quantity to Deduct <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={partForm.qty}
                  onChange={(e) => setPartForm({ ...partForm, qty: e.target.value })}
                  placeholder="e.g. 1, 4, 0.5"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Selling Price per Unit (Rs.)</label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={partForm.sellingPriceOverride}
                  onChange={(e) => setPartForm({ ...partForm, sellingPriceOverride: e.target.value })}
                  placeholder="Selling price"
                />
              </div>
            </div>

            {/* Feature WW-F3: Batch Breakdown Preview Before FIFO Deduction */}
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
                <div style={{ marginTop: '14px', padding: '10px 14px', background: 'var(--bg-main)', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '12px' }}>
                  <div style={{ fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <Package size={14} />
                      <span>FIFO Batch Allocation Preview</span>
                    </div>
                    {batchBreakdown.length > 1 && (
                      <span style={{ fontSize: '11px', color: 'var(--warning-text)', fontWeight: 600 }}>Multi-Batch Split ({batchBreakdown.length} batches)</span>
                    )}
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {batchBreakdown.map((b, idx) => (
                      <div key={b.batchNo || idx} style={{ display: 'flex', justifyContent: 'space-between', padding: '2px 0', borderBottom: idx < batchBreakdown.length - 1 ? '1px dashed var(--border-subtle)' : 'none' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <Layers size={13} style={{ color: idx === 0 ? 'var(--success)' : 'var(--primary)' }} />
                          <span>{idx === 0 ? 'Oldest Batch' : 'Next Batch'} <strong>#{b.batchNo}</strong></span>
                          <span style={{ color: 'var(--text-muted)' }}>({b.remainingInBatch} in stock{canViewConfidential ? ` @ Rs. ${b.unitCost?.toLocaleString()}` : ''})</span>
                        </span>
                        <span style={{ fontWeight: 700, color: 'var(--primary)' }}>
                          Deduct: {b.deductQty} unit{b.deductQty === 1 ? '' : 's'}
                        </span>
                      </div>
                    ))}
                  </div>
                  {remainingToDeduct > 0 && (
                    <div style={{ marginTop: '6px', color: 'var(--danger-text)', fontWeight: 600, fontSize: '11px', display: 'flex', alignItems: 'center', gap: '4px' }}>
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsCancelModalOpen(false)}
                disabled={isSubmitting}
              >
                Keep Job Active
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={handleConfirmCancel}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Cancelling...' : 'Confirm Job Cancellation'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <div className="form-group">
            <label className="form-label">Reason for Cancellation <span className="req">*</span></label>
            <textarea
              className="form-textarea"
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
          onClose={() => setIsGenerateInvoiceOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsGenerateInvoiceOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleGenerateInvoice}
                disabled={isSubmitting}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
              >
                <span>{isSubmitting ? 'Generating...' : 'Generate Invoice & Service Sticker'}</span>
                {!isSubmitting && <ArrowRight size={14} />}
              </button>
            </>
          }
        >
          <div>
            {formError && (
              <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
                {formError}
              </div>
            )}
            <p style={{ margin: '0 0 16px 0', fontSize: '13px', color: 'var(--text-muted)' }}>
              This will snapshot all {job.tasks.length} service task items and {job.parts.length} part usage lines into an official customer invoice with an attached windshield reminder sticker.
            </p>
            <div className="form-group">
              <label className="form-label">Discount Amount (Rs.)</label>
              <input
                type="number"
                min="0"
                step="any"
                className="form-input"
                value={invoiceDiscount}
                onChange={(e) => setInvoiceDiscount(e.target.value)}
                placeholder="Optional discount"
              />
            </div>
            <div style={{ padding: '14px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', fontSize: '13px', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span>Subtotal:</span>
                <strong>Rs. {job.totalBill.toLocaleString()}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
                <span>Discount:</span>
                <strong style={{ color: 'var(--danger)' }}>
                  Rs. {(parseFloat(invoiceDiscount) || 0).toLocaleString()}
                </strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px', fontWeight: 800, color: 'var(--primary)', paddingTop: '8px', borderTop: '1px solid var(--border-color)' }}>
                <span>Grand Total:</span>
                <span>
                  Rs. {Math.max(0, job.totalBill - (parseFloat(invoiceDiscount) || 0)).toLocaleString()}
                </span>
              </div>
            </div>

            {/* One-step payment collection on job close */}
            <div style={{ padding: '14px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: '#FAFBFD' }}>
              <div style={{ fontSize: '12px', fontWeight: 700, marginBottom: '8px', color: 'var(--text-main)' }}>
                Collect Payment Now (Optional)
              </div>
              <div className="form-row">
                <div className="form-group" style={{ marginBottom: closePaymentMode === 'unpaid' ? 0 : '10px' }}>
                  <label className="form-label">Payment Status</label>
                  <select
                    className="form-select"
                    value={closePaymentMode}
                    onChange={(e) => setClosePaymentMode(e.target.value)}
                  >
                    <option value="unpaid">Leave Unpaid (Pay Later)</option>
                    <option value="full">Collect Full Payment Now</option>
                    <option value="partial">Collect Partial Payment</option>
                  </select>
                </div>

                {closePaymentMode !== 'unpaid' && (
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label className="form-label">Payment Method</label>
                    <select
                      className="form-select"
                      value={closePaymentMethod}
                      onChange={(e) => setClosePaymentMethod(e.target.value)}
                    >
                      <option>Cash</option>
                      <option>Credit / Debit Card</option>
                      <option>Bank Transfer</option>
                      <option>Cheque</option>
                    </select>
                  </div>
                )}
              </div>

              {closePaymentMode !== 'unpaid' && (
                <div className="form-row">
                  {closePaymentMode === 'partial' && (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label">Amount Paid (Rs.) <span className="req">*</span></label>
                      <input
                        type="number"
                        step="any"
                        className="form-input"
                        value={closePaymentAmount}
                        onChange={(e) => setClosePaymentAmount(e.target.value)}
                        placeholder="Enter partial amount"
                      />
                    </div>
                  )}
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label">Reference No. (Optional)</label>
                    <input
                      type="text"
                      className="form-input"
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
