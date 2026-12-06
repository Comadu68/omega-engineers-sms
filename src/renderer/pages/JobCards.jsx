import React, { useEffect, useRef, useState } from 'react'
import { Search, Plus, ArrowRight, X, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { CustomerPicker, recordRecentCustomer } from '../components/CustomerPicker'
import { JobCardDetail } from './JobCardDetail'
import { canPerformAction } from '../utils/actionPermissions'
import { validateCustomerInputs } from '../utils/customerValidation'

const EMPTY_INLINE_CUSTOMER = {
  fullName: '',
  phone: '',
  email: '',
  address: '',
  notes: ''
}

const EMPTY_INLINE_VEHICLE = {
  registrationNo: '',
  make: '',
  model: '',
  year: '',
  mileage: ''
}

export const JobCards = ({ initialSelectedJobId = null, onSelectJobId = null, prefillData = null, onNavigateToInvoice, currentUser = null }) => {
  const [activeUser, setActiveUser] = useState(currentUser)
  const [internalSelectedJobId, setInternalSelectedJobId] = useState(initialSelectedJobId)
  const selectedJobId = onSelectJobId ? initialSelectedJobId : internalSelectedJobId
  const setSelectedJobId = (id) => {
    if (onSelectJobId) {
      onSelectJobId(id)
    } else {
      setInternalSelectedJobId(id)
    }
  }
  const [jobCards, setJobCards] = useState([])
  const [mechanics, setMechanics] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [activeFilter, setActiveFilter] = useState('all') // 'all', 'pending', 'in_progress', 'completed', 'cancelled'
  const [toast, setToast] = useState(null)

  // New Job Card Modal
  const [isNewJobModalOpen, setIsNewJobModalOpen] = useState(false)
  const [selectedCustomerObj, setSelectedCustomerObj] = useState(null)
  const [customerVehicles, setCustomerVehicles] = useState([])
  const [vehicleSearch, setVehicleSearch] = useState('')
  const [jobForm, setJobForm] = useState({
    customerId: '',
    vehicleId: '',
    appointmentId: null,
    complaint: '',
    serviceDetails: '',
    odometer: '',
    mechanicId: '',
    tasks: [{ description: '', serviceCharge: '' }]
  })
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Inline Customer & Vehicle Sub-Modals (UX-01)
  const [inlineCustomerOpen, setInlineCustomerOpen] = useState(false)
  const [inlineCustomerForm, setInlineCustomerForm] = useState(EMPTY_INLINE_CUSTOMER)
  const [inlineCustomerFieldErrors, setInlineCustomerFieldErrors] = useState({})
  const [inlineCustomerError, setInlineCustomerError] = useState('')
  const [inlineDuplicateDialog, setInlineDuplicateDialog] = useState(null)
  const [inlineVehicleOpen, setInlineVehicleOpen] = useState(false)
  const [inlineVehicleForm, setInlineVehicleForm] = useState(EMPTY_INLINE_VEHICLE)
  const [inlineVehicleError, setInlineVehicleError] = useState('')
  const [inlineSubmitting, setInlineSubmitting] = useState(false)
  const [keepJobModalOnCreate, setKeepJobModalOnCreate] = useState(false)

  const customerSearchInputRef = useRef(null)
  const odometerInputRef = useRef(null)
  const complaintInputRef = useRef(null)
  const taskDescRefs = useRef([])

  const showToast = (message, actionLabel = null, onAction = null) => {
    setToast({ message, actionLabel, onAction })
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev))
    }, 5000)
  }

  useEffect(() => {
    if (currentUser) {
      setActiveUser(currentUser)
    } else if (!activeUser && window.omega?.auth?.getCurrentUser) {
      window.omega.auth.getCurrentUser().then(setActiveUser).catch(() => {})
    }
  }, [currentUser])

  const canCreateJob = canPerformAction(activeUser, 'jobs.create')

  const loadData = async () => {
    try {
      setLoading(true)
      const [jobsList, allMechs] = await Promise.all([
        window.omega.jobs.list({ search }),
        window.omega.mechanics.list()
      ])
      setJobCards(jobsList)
      setMechanics(allMechs.filter((m) => m.isActive === 1))
    } catch (err) {
      console.error('Failed to load job cards:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!selectedJobId) {
      loadData()
    }
  }, [search, selectedJobId])

  useEffect(() => {
    if (prefillData) {
      openNewJobModalWithPrefill(prefillData)
    }
  }, [prefillData])

  const openNewJobModalWithPrefill = async (prefill) => {
    if (!canCreateJob) return
    setFormError('')
    setVehicleSearch('')
    try {
      const effectiveCustomerId = prefill.customerId || ''
      let customerObj = null
      let vehList = []
      if (effectiveCustomerId) {
        customerObj = await window.omega.customers.get(effectiveCustomerId)
        vehList = await window.omega.vehicles.list({ customerId: effectiveCustomerId })
      }
      setSelectedCustomerObj(customerObj)
      setCustomerVehicles(vehList)

      setJobForm({
        customerId: effectiveCustomerId,
        vehicleId: prefill.vehicleId || (vehList[0]?.id || ''),
        appointmentId: prefill.appointmentId || null,
        complaint: prefill.complaint || '',
        serviceDetails: '',
        odometer: '',
        mechanicId: '',
        tasks: [{ description: '', serviceCharge: '' }]
      })
      setIsNewJobModalOpen(true)
    } catch (err) {
      console.error('Failed to prepare prefilled job form:', err)
    }
  }

  const openNewJobModal = () => {
    if (!canCreateJob) return
    setFormError('')
    setVehicleSearch('')
    setSelectedCustomerObj(null)
    setCustomerVehicles([])
    setJobForm({
      customerId: '',
      vehicleId: '',
      appointmentId: null,
      complaint: '',
      serviceDetails: '',
      odometer: '',
      mechanicId: '',
      tasks: [{ description: '', serviceCharge: '' }]
    })
    setIsNewJobModalOpen(true)
  }

  const handleCustomerSelect = async (customerObj) => {
    if (!customerObj) {
      setSelectedCustomerObj(null)
      setCustomerVehicles([])
      setVehicleSearch('')
      setJobForm((prev) => ({ ...prev, customerId: '', vehicleId: '' }))
      return
    }
    setSelectedCustomerObj(customerObj)
    setVehicleSearch('')
    setJobForm((prev) => ({ ...prev, customerId: customerObj.id, vehicleId: '' }))
    try {
      const vehList = await window.omega.vehicles.list({ customerId: customerObj.id })
      setCustomerVehicles(vehList)
      if (vehList.length > 0) {
        const firstVeh = vehList[0]
        setJobForm((prev) => ({
          ...prev,
          vehicleId: firstVeh.id,
          odometer: !prev.odometer && firstVeh.mileage ? String(firstVeh.mileage) : prev.odometer
        }))
        setTimeout(() => complaintInputRef.current?.focus(), 40)
      }
    } catch (err) {
      console.error('Failed to load vehicles:', err)
    }
  }

  useEffect(() => {
    if (!isNewJobModalOpen || !jobForm.customerId) return
    let active = true
    const timer = setTimeout(async () => {
      try {
        const vehList = await window.omega.vehicles.list({
          customerId: jobForm.customerId,
          search: vehicleSearch.trim()
        })
        if (active) setCustomerVehicles(vehList)
      } catch (err) {
        console.error('Vehicle search failed:', err)
      }
    }, 200)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [vehicleSearch, jobForm.customerId, isNewJobModalOpen])

  const handleInlineCustomerSave = async (e, { allowDuplicate = false, keepAdding = false } = {}) => {
    if (e && e.preventDefault) e.preventDefault()
    setInlineCustomerError('')
    setInlineCustomerFieldErrors({})

    const errs = validateCustomerInputs(inlineCustomerForm)
    if (Object.keys(errs).length > 0) {
      setInlineCustomerFieldErrors(errs)
      setInlineCustomerError('Please correct the highlighted fields.')
      return
    }

    try {
      setInlineSubmitting(true)
      const res = await window.omega.customers.create({
        ...inlineCustomerForm,
        allowDuplicatePhone: allowDuplicate
      })

      if (res?.duplicateWarning) {
        setInlineDuplicateDialog(res.duplicates || [])
        return
      }

      if (res?.id) {
        recordRecentCustomer(res.id)
        const createdCustomer = {
          id: res.id,
          fullName: res.fullName,
          phone: res.phone,
          vehicleCount: 0
        }
        setSelectedCustomerObj(createdCustomer)
        setCustomerVehicles([])
        setJobForm((prev) => ({ ...prev, customerId: res.id, vehicleId: '' }))
        showToast('Customer added')
      }

      setInlineDuplicateDialog(null)
      setInlineCustomerForm(EMPTY_INLINE_CUSTOMER)
      if (!keepAdding) {
        setInlineCustomerOpen(false)
      }
    } catch (err) {
      setInlineCustomerError(err.message || 'Failed to create customer.')
    } finally {
      setInlineSubmitting(false)
    }
  }

  const handleInlineVehicleSave = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    setInlineVehicleError('')
    if (!jobForm.customerId) {
      setInlineVehicleError('Select or add a customer first.')
      return
    }
    if (
      !inlineVehicleForm.registrationNo.trim() ||
      !inlineVehicleForm.make.trim() ||
      !inlineVehicleForm.model.trim()
    ) {
      setInlineVehicleError('Registration No, Make, and Model are required.')
      return
    }

    try {
      setInlineSubmitting(true)
      const created = await window.omega.vehicles.create({
        ...inlineVehicleForm,
        customerId: jobForm.customerId
      })
      setCustomerVehicles((prev) => [created, ...prev])
      setSelectedCustomerObj((prev) =>
        prev ? { ...prev, vehicleCount: (prev.vehicleCount || 0) + 1 } : prev
      )
      setJobForm((prev) => ({
        ...prev,
        vehicleId: created.id,
        odometer: !prev.odometer && created.mileage ? String(created.mileage) : prev.odometer
      }))
      setInlineVehicleOpen(false)
      setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
      showToast('Vehicle added')
      setTimeout(() => (created.mileage ? complaintInputRef.current : odometerInputRef.current)?.focus(), 40)
    } catch (err) {
      setInlineVehicleError(err.message || 'Failed to register vehicle.')
    } finally {
      setInlineSubmitting(false)
    }
  }

  const handleAddTaskRow = (focusNew = false) => {
    setJobForm((prev) => {
      const nextIdx = prev.tasks.length
      if (focusNew) {
        setTimeout(() => taskDescRefs.current[nextIdx]?.focus(), 20)
      }
      return {
        ...prev,
        tasks: [...prev.tasks, { description: '', serviceCharge: '' }]
      }
    })
  }

  const handleTaskChange = (idx, field, val) => {
    setJobForm((prev) => {
      const updated = [...prev.tasks]
      updated[idx][field] = val
      return { ...prev, tasks: updated }
    })
  }

  const handleRemoveTaskRow = (idx) => {
    setJobForm((prev) => ({
      ...prev,
      tasks: prev.tasks.filter((_, i) => i !== idx)
    }))
  }

  const handleCreateJobCard = async (e) => {
    if (e && e.preventDefault) e.preventDefault()
    setFormError('')

    if (!jobForm.customerId) {
      setFormError('Select or add a customer.')
      customerSearchInputRef.current?.focus()
      return
    }
    if (!jobForm.vehicleId || !jobForm.complaint.trim()) {
      setFormError('Registered Vehicle and Complaint / Service Request are required.')
      return
    }

    try {
      setIsSubmitting(true)
      const validTasks = jobForm.tasks.filter((t) => t.description && t.description.trim())
      const newJob = await window.omega.jobs.create({
        ...jobForm,
        tasks: validTasks,
        mechanicId: jobForm.mechanicId ? parseInt(jobForm.mechanicId, 10) : null
      })
      recordRecentCustomer(jobForm.customerId)
      if (keepJobModalOnCreate) {
        openNewJobModal()
        loadData()
        showToast(`Job Card ${newJob.jobNo} created`, 'Open Job', () => setSelectedJobId(newJob.id))
      } else {
        setIsNewJobModalOpen(false)
        setSelectedJobId(newJob.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to open job card.')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Count stats across all matching jobs (independent of active status chip)
  const allCount = jobCards.length
  const pendingCount = jobCards.filter((j) => j.status === 'pending').length
  const inProgressCount = jobCards.filter((j) => j.status === 'in_progress').length
  const completedCount = jobCards.filter((j) => j.status === 'completed').length
  const cancelledCount = jobCards.filter((j) => j.status === 'cancelled').length
  const filteredJobCards = activeFilter === 'all'
    ? jobCards
    : jobCards.filter((j) => j.status === activeFilter)

  // If a specific job detail is opened
  if (selectedJobId) {
    return (
      <JobCardDetail
        jobId={selectedJobId}
        onBack={() => setSelectedJobId(null)}
        onNavigateToInvoice={onNavigateToInvoice}
        currentUser={currentUser}
      />
    )
  }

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
            boxShadow: '0 8px 24px rgba(0,0,0,0.2)',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            fontSize: '13px'
          }}
        >
          <CheckCircle2 size={16} color="#34D399" />
          <span>{toast.message}</span>
          {toast.actionLabel && toast.onAction && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              style={{ padding: '2px 8px' }}
              onClick={() => {
                toast.onAction()
                setToast(null)
              }}
            >
              {toast.actionLabel}
            </button>
          )}
        </div>
      )}
      {/* Top Toolbar */}
      <div className="toolbar">
        <div className="search-input-wrap">
          <span className="search-icon" style={{ display: 'inline-flex', alignItems: 'center' }}>
            <Search size={14} />
          </span>
          <input
            type="text"
            className="search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by Job ID, customer, vehicle no..."
          />
        </div>
        {canCreateJob && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={openNewJobModal}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <Plus size={15} />
            <span>New Job Card</span>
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
            All Jobs <span className="chip-count">{allCount}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'pending' ? 'active' : ''}`}
            onClick={() => setActiveFilter('pending')}
          >
            Pending <span className="chip-count">{pendingCount}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'in_progress' ? 'active' : ''}`}
            onClick={() => setActiveFilter('in_progress')}
          >
            In Progress <span className="chip-count">{inProgressCount}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'completed' ? 'active' : ''}`}
            onClick={() => setActiveFilter('completed')}
          >
            Completed <span className="chip-count">{completedCount}</span>
          </button>
          <button
            type="button"
            className={`chip ${activeFilter === 'cancelled' ? 'active' : ''}`}
            onClick={() => setActiveFilter('cancelled')}
          >
            Cancelled <span className="chip-count">{cancelledCount}</span>
          </button>
        </div>
      </div>

      {/* Main Job Cards Table */}
      <div className="card" style={{ padding: 0, overflow: 'hidden', marginBottom: '24px' }}>
        {loading ? (
          <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
            Loading job cards...
          </div>
        ) : filteredJobCards.length === 0 ? (
          <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
            {canCreateJob
              ? 'No job cards found for this filter. Click "+ New Job Card" to open one.'
              : 'No job cards found for this filter.'}
          </div>
        ) : (
          <table className="data-table">
            <thead>
              <tr>
                <th>Job Card ID</th>
                <th>Customer</th>
                <th>Vehicle No &amp; Model</th>
                <th>Service / Issue</th>
                <th>Assigned Mechanic</th>
                <th>Date Opened</th>
                <th>Status</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredJobCards.map((j) => (
                <tr key={j.id}>
                  <td style={{ fontWeight: 800 }}>{j.jobNo}</td>
                  <td>
                    <div style={{ fontWeight: 600 }}>{j.customerName}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{j.customerPhone}</div>
                  </td>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--primary)' }}>{j.registrationNo}</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{j.vehicleMake} {j.vehicleModel}</div>
                  </td>
                  <td style={{ maxWidth: '220px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {j.complaint}
                  </td>
                  <td>
                    {j.mechanicName ? (
                      <span style={{ fontWeight: 600 }}>{j.mechanicName}</span>
                    ) : (
                      <span style={{ color: 'var(--text-light)', fontStyle: 'italic' }}>Unassigned</span>
                    )}
                  </td>
                  <td style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
                    {j.openedAt ? j.openedAt.slice(0, 10) : '—'}
                  </td>
                  <td><Badge status={j.status} /></td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                      onClick={() => setSelectedJobId(j.id)}
                    >
                      <span>View Details</span>
                      <ArrowRight size={13} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Available Mechanics Panel at Bottom (Master Guide Spec) */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Available Mechanics for Work Assignment</h3>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
            Quick overview of technicians ready for pending work allocation
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px' }}>
          {mechanics.map((m) => (
            <div
              key={m.id}
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                background: 'var(--bg-main)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between'
              }}
            >
              <div>
                <div style={{ fontWeight: 700, fontSize: '13px' }}>{m.name}</div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.specialty}</div>
                <div style={{ fontSize: '11px', marginTop: '2px' }}>
                  Workload: <strong>{m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}</strong>
                </div>
              </div>
              <Badge status={m.availabilityStatus} />
            </div>
          ))}
        </div>
      </div>

      {/* New Job Card Modal */}
      {isNewJobModalOpen && (
        <Modal
          isOpen={true}
          title="Open New Job Card"
          size="lg"
          onClose={() => {
            if (!inlineCustomerOpen && !inlineVehicleOpen) {
              setIsNewJobModalOpen(false)
            }
          }}
          footer={
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%', gap: '12px' }}>
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={keepJobModalOnCreate}
                  onChange={(e) => setKeepJobModalOnCreate(e.target.checked)}
                />
                <span>Save &amp; keep open for next car</span>
              </label>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsNewJobModalOpen(false)}
                  disabled={isSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="new-job-form"
                  className="btn btn-primary"
                  disabled={isSubmitting}
                >
                  {isSubmitting ? 'Opening Job...' : (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                      <span>Open Job Card</span>
                      <ArrowRight size={14} />
                    </span>
                  )}
                </button>
              </div>
            </div>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}

          <form
            id="new-job-form"
            onSubmit={handleCreateJobCard}
            onKeyDown={(e) => {
              if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && !inlineCustomerOpen && !inlineVehicleOpen) {
                e.preventDefault()
                handleCreateJobCard(e)
              }
            }}
          >
            <div className="form-row">
              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="form-label" style={{ margin: 0 }}>Customer <span className="req">*</span></label>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    style={{ padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                    onClick={() => {
                      setInlineCustomerError('')
                      setInlineCustomerFieldErrors({})
                      setInlineDuplicateDialog(null)
                      setInlineCustomerForm(EMPTY_INLINE_CUSTOMER)
                      setInlineCustomerOpen(true)
                    }}
                  >
                    <Plus size={12} />
                    <span>New</span>
                  </button>
                </div>
                <CustomerPicker
                  selectedCustomer={selectedCustomerObj}
                  onSelect={handleCustomerSelect}
                  autoFocus={!inlineCustomerOpen && !inlineVehicleOpen}
                  inputRef={customerSearchInputRef}
                />
              </div>

              <div className="form-group">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label className="form-label" style={{ margin: 0 }}>Vehicle <span className="req">*</span></label>
                  {jobForm.customerId && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      style={{ padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => {
                        setInlineVehicleError('')
                        setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
                        setInlineVehicleOpen(true)
                      }}
                    >
                      <Plus size={12} />
                      <span>New</span>
                    </button>
                  )}
                </div>
                {jobForm.customerId && customerVehicles.length > 3 && (
                  <input
                    type="text"
                    className="form-input"
                    style={{ marginBottom: '6px' }}
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Filter customer vehicles..."
                  />
                )}
                {!jobForm.customerId ? (
                  <div style={{ padding: '8px 12px', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-sm)', fontSize: '12px', color: 'var(--text-muted)' }}>
                    Select or add a customer first
                  </div>
                ) : customerVehicles.length === 0 ? (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '8px 12px', border: '1px dashed var(--border-color)', borderRadius: 'var(--radius-sm)', fontSize: '12px', color: 'var(--text-muted)' }}>
                    <span>No vehicles found for customer</span>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setInlineVehicleError('')
                        setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
                        setInlineVehicleOpen(true)
                      }}
                    >
                      + Add Vehicle
                    </button>
                  </div>
                ) : (
                  <select
                    className="form-select"
                    value={jobForm.vehicleId}
                    onChange={(e) => {
                      const nextId = e.target.value
                      const chosen = customerVehicles.find((v) => String(v.id) === String(nextId))
                      setJobForm((prev) => ({
                        ...prev,
                        vehicleId: nextId,
                        odometer: !prev.odometer && chosen?.mileage ? String(chosen.mileage) : prev.odometer
                      }))
                    }}
                    required
                  >
                    <option value="">Select vehicle...</option>
                    {customerVehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNo} — {v.make} {v.model}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Assign Mechanic</label>
                <select
                  className="form-select"
                  value={jobForm.mechanicId}
                  onChange={(e) => setJobForm({ ...jobForm, mechanicId: e.target.value })}
                >
                  <option value="">-- Assign Later / Unassigned --</option>
                  {mechanics.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({m.specialty}) • {m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-group">
                <label className="form-label">Current Odometer (km)</label>
                <input
                  ref={odometerInputRef}
                  type="number"
                  className="form-input"
                  value={jobForm.odometer}
                  onChange={(e) => setJobForm({ ...jobForm, odometer: e.target.value })}
                  placeholder="e.g. 45000"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Customer Complaint / Service Request <span className="req">*</span></label>
              <textarea
                ref={complaintInputRef}
                className="form-textarea"
                rows={2}
                value={jobForm.complaint}
                onChange={(e) => setJobForm({ ...jobForm, complaint: e.target.value })}
                placeholder="Describe vehicle issues, required service items, or symptoms..."
                required
              />
            </div>

            {/* Initial Tasks */}
            <div style={{ marginTop: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                <label className="form-label" style={{ margin: 0 }}>Initial Service Operations / Tasks (Enter on last charge adds row)</label>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                  onClick={() => handleAddTaskRow(true)}
                >
                  <Plus size={13} />
                  <span>Add Row</span>
                </button>
              </div>

              {jobForm.tasks.map((t, idx) => (
                <div key={idx} className="form-row" style={{ marginBottom: '8px' }}>
                  <div style={{ flex: 2 }}>
                    <input
                      ref={(el) => { taskDescRefs.current[idx] = el }}
                      type="text"
                      className="form-input"
                      value={t.description}
                      onChange={(e) => handleTaskChange(idx, 'description', e.target.value)}
                      placeholder="e.g. Oil change, Brake pad replacement"
                    />
                  </div>
                  <div style={{ flex: 1 }}>
                    <input
                      type="number"
                      className="form-input"
                      value={t.serviceCharge}
                      onChange={(e) => handleTaskChange(idx, 'serviceCharge', e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && idx === jobForm.tasks.length - 1) {
                          e.preventDefault()
                          handleAddTaskRow(true)
                        }
                      }}
                      placeholder="Labour charge (Rs.)"
                    />
                  </div>
                  {jobForm.tasks.length > 1 && (
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      style={{ padding: '0 8px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                      onClick={() => handleRemoveTaskRow(idx)}
                      title="Remove task"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </form>
        </Modal>
      )}

      {/* UX-01 Inline Customer Modal */}
      {inlineCustomerOpen && (
        <Modal
          isOpen={true}
          title="Quick Add Customer"
          onClose={() => {
            setInlineDuplicateDialog(null)
            setInlineCustomerOpen(false)
          }}
          footer={
            inlineDuplicateDialog ? (
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setInlineDuplicateDialog(null)}
                  disabled={inlineSubmitting}
                >
                  Edit Phone
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => handleInlineCustomerSave(null, { allowDuplicate: true })}
                  disabled={inlineSubmitting}
                >
                  Create Anyway (Shared Phone)
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end', width: '100%' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setInlineCustomerOpen(false)}
                  disabled={inlineSubmitting}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={(e) => handleInlineCustomerSave(e, { keepAdding: true })}
                  disabled={inlineSubmitting}
                >
                  Save &amp; Add Another
                </button>
                <button
                  type="submit"
                  form="inline-customer-form"
                  className="btn btn-primary"
                  disabled={inlineSubmitting}
                >
                  {inlineSubmitting ? 'Saving...' : 'Save Customer'}
                </button>
              </div>
            )
          }
        >
          {inlineCustomerError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {inlineCustomerError}
            </div>
          )}

          {inlineDuplicateDialog ? (
            <div>
              <div style={{ background: '#FEF3C7', border: '1px solid #FCD34D', borderRadius: '6px', padding: '10px 12px', marginBottom: '12px', fontSize: '12px', color: '#92400E', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={16} />
                <span>Phone number <strong>{inlineCustomerForm.phone}</strong> is already registered. Select an existing customer below to avoid duplicates:</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {inlineDuplicateDialog.map((dup) => (
                  <div
                    key={dup.id}
                    style={{ border: '1px solid var(--border-color)', borderRadius: '6px', padding: '10px 12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                  >
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '13px' }}>{dup.fullName}</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        {dup.phone} • {dup.vehicleCount || 0} vehicles
                      </div>
                    </div>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => {
                        setInlineDuplicateDialog(null)
                        setInlineCustomerOpen(false)
                        handleCustomerSelect(dup)
                      }}
                    >
                      Use Existing Customer
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form id="inline-customer-form" onSubmit={(e) => handleInlineCustomerSave(e)}>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Full Name <span className="req">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    value={inlineCustomerForm.fullName}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, fullName: e.target.value })}
                    placeholder="e.g. Anura Perera"
                    autoFocus
                    required
                  />
                  {inlineCustomerFieldErrors.fullName && (
                    <div style={{ color: '#EF4444', fontSize: '11px', marginTop: '3px' }}>{inlineCustomerFieldErrors.fullName}</div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Phone <span className="req">*</span></label>
                  <input
                    type="text"
                    className="form-input"
                    value={inlineCustomerForm.phone}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, phone: e.target.value })}
                    placeholder="077 123 4567"
                    required
                  />
                  {inlineCustomerFieldErrors.phone && (
                    <div style={{ color: '#EF4444', fontSize: '11px', marginTop: '3px' }}>{inlineCustomerFieldErrors.phone}</div>
                  )}
                </div>
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={inlineCustomerForm.email}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, email: e.target.value })}
                    placeholder="Optional"
                  />
                  {inlineCustomerFieldErrors.email && (
                    <div style={{ color: '#EF4444', fontSize: '11px', marginTop: '3px' }}>{inlineCustomerFieldErrors.email}</div>
                  )}
                </div>
                <div className="form-group">
                  <label className="form-label">Address</label>
                  <input
                    type="text"
                    className="form-input"
                    value={inlineCustomerForm.address}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, address: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Notes</label>
                <input
                  type="text"
                  className="form-input"
                  value={inlineCustomerForm.notes}
                  onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, notes: e.target.value })}
                  placeholder="Optional customer notes"
                />
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* UX-01 Inline Vehicle Modal */}
      {inlineVehicleOpen && (
        <Modal
          isOpen={true}
          title={`Quick Add Vehicle${selectedCustomerObj ? ` for ${selectedCustomerObj.fullName}` : ''}`}
          onClose={() => setInlineVehicleOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setInlineVehicleOpen(false)}
                disabled={inlineSubmitting}
              >
                Cancel
              </button>
              <button
                type="submit"
                form="inline-vehicle-form"
                className="btn btn-primary"
                disabled={inlineSubmitting}
              >
                {inlineSubmitting ? 'Saving...' : 'Save Vehicle'}
              </button>
            </>
          }
        >
          {inlineVehicleError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '12px' }}>
              {inlineVehicleError}
            </div>
          )}
          <form id="inline-vehicle-form" onSubmit={handleInlineVehicleSave}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Registration No <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={inlineVehicleForm.registrationNo}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, registrationNo: e.target.value.toUpperCase() })}
                  placeholder="WP CAB-1234"
                  autoFocus
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Make <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={inlineVehicleForm.make}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, make: e.target.value })}
                  placeholder="Toyota"
                  required
                />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Model <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={inlineVehicleForm.model}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, model: e.target.value })}
                  placeholder="Axio"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Year</label>
                <input
                  type="number"
                  className="form-input"
                  value={inlineVehicleForm.year}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, year: e.target.value })}
                  placeholder="2018"
                />
              </div>
            </div>
            <div className="form-group">
              <label className="form-label">Current Mileage (km)</label>
              <input
                type="number"
                className="form-input"
                value={inlineVehicleForm.mileage}
                onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, mileage: e.target.value })}
                placeholder="Prefills Job Card odometer"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
