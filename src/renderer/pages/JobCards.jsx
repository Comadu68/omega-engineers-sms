import React, { useEffect, useRef, useState } from 'react'
import { Plus, ArrowRight, X, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { CustomerPicker, recordRecentCustomer } from '../components/CustomerPicker'
import { JobCardDetail } from './JobCardDetail'
import { canPerformAction } from '../utils/actionPermissions'
import { validateCustomerInputs } from '../utils/customerValidation'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Input, SearchInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Checkbox } from '@/components/ui/checkbox'
import { Alert } from '@/components/ui/alert'
import { FilterChip } from '@/components/ui/filter-chip'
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
  const [activeFilter, setActiveFilter] = useState('all')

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
    if (actionLabel && onAction) {
      toast.success(message, {
        action: { label: actionLabel, onClick: onAction }
      })
    } else {
      toast.success(message)
    }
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

  const allCount = jobCards.length
  const pendingCount = jobCards.filter((j) => j.status === 'pending').length
  const inProgressCount = jobCards.filter((j) => j.status === 'in_progress').length
  const completedCount = jobCards.filter((j) => j.status === 'completed').length
  const cancelledCount = jobCards.filter((j) => j.status === 'cancelled').length
  const filteredJobCards = activeFilter === 'all'
    ? jobCards
    : jobCards.filter((j) => j.status === activeFilter)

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
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Top Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5">
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by Job ID, customer, vehicle no..."
        />
        {canCreateJob && (
          <Button onClick={openNewJobModal}>
            <Plus size={15} />
            <span>New Job Card</span>
          </Button>
        )}
      </div>

      {/* Filter Chips */}
      <div className="mb-3.5 flex flex-wrap items-center gap-2">
        <FilterChip active={activeFilter === 'all'} count={allCount} onClick={() => setActiveFilter('all')}>
          All Jobs
        </FilterChip>
        <FilterChip active={activeFilter === 'pending'} count={pendingCount} onClick={() => setActiveFilter('pending')}>
          Pending
        </FilterChip>
        <FilterChip active={activeFilter === 'in_progress'} count={inProgressCount} onClick={() => setActiveFilter('in_progress')}>
          In Progress
        </FilterChip>
        <FilterChip active={activeFilter === 'completed'} count={completedCount} onClick={() => setActiveFilter('completed')}>
          Completed
        </FilterChip>
        <FilterChip active={activeFilter === 'cancelled'} count={cancelledCount} onClick={() => setActiveFilter('cancelled')}>
          Cancelled
        </FilterChip>
      </div>

      {/* Main Job Cards Table */}
      <Card className="mb-6 overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-3/4" />
          </div>
        ) : filteredJobCards.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-muted-foreground">
            {canCreateJob
              ? 'No job cards found for this filter. Click "+ New Job Card" to open one.'
              : 'No job cards found for this filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Job Card ID</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Vehicle No &amp; Model</TableHead>
                  <TableHead>Service / Issue</TableHead>
                  <TableHead>Assigned Mechanic</TableHead>
                  <TableHead>Date Opened</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredJobCards.map((j) => (
                  <TableRow key={j.id}>
                    <TableCell className="font-extrabold">{j.jobNo}</TableCell>
                    <TableCell>
                      <div className="font-semibold">{j.customerName}</div>
                      <div className="text-[11px] text-muted-foreground">{j.customerPhone}</div>
                    </TableCell>
                    <TableCell>
                      <div className="font-bold text-primary">{j.registrationNo}</div>
                      <div className="text-[11px] text-muted-foreground">{j.vehicleMake} {j.vehicleModel}</div>
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate">{j.complaint}</TableCell>
                    <TableCell>
                      {j.mechanicName ? (
                        <span className="font-semibold">{j.mechanicName}</span>
                      ) : (
                        <span className="italic text-text-light">Unassigned</span>
                      )}
                    </TableCell>
                    <TableCell className="text-[12px] text-muted-foreground">
                      {j.openedAt ? j.openedAt.slice(0, 10) : '—'}
                    </TableCell>
                    <TableCell><Badge status={j.status} /></TableCell>
                    <TableCell>
                      <Button size="sm" variant="secondary" onClick={() => setSelectedJobId(j.id)}>
                        <span>View Details</span>
                        <ArrowRight size={13} />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Available Mechanics Panel */}
      <Card>
        <CardHeader>
          <CardTitle>Available Mechanics for Work Assignment</CardTitle>
          <div className="text-[12px] text-muted-foreground">
            Quick overview of technicians ready for pending work allocation
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-3.5">
            {mechanics.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-background px-3.5 py-3"
              >
                <div>
                  <div className="text-[13px] font-bold">{m.name}</div>
                  <div className="text-[11px] text-muted-foreground">{m.specialty}</div>
                  <div className="mt-0.5 text-[11px]">
                    Workload: <strong>{m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}</strong>
                  </div>
                </div>
                <Badge status={m.availabilityStatus} />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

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
            <div className="flex w-full items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-[12px] text-muted-foreground">
                <Checkbox
                  checked={keepJobModalOnCreate}
                  onCheckedChange={(checked) => setKeepJobModalOnCreate(Boolean(checked))}
                />
                <span>Save &amp; keep open for next car</span>
              </label>
              <div className="flex gap-2">
                <Button variant="secondary" onClick={() => setIsNewJobModalOpen(false)} disabled={isSubmitting}>
                  Cancel
                </Button>
                <Button type="submit" form="new-job-form" disabled={isSubmitting}>
                  {isSubmitting ? 'Opening Job...' : (
                    <>
                      <span>Open Job Card</span>
                      <ArrowRight size={14} />
                    </>
                  )}
                </Button>
              </div>
            </div>
          }
        >
          {formError && (
            <Alert variant="destructive" className="mb-3.5">
              {formError}
            </Alert>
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
            className="space-y-4"
          >
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label required className="mb-0">Customer</Label>
                  <Button
                    size="xs"
                    variant="secondary"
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
                  </Button>
                </div>
                <CustomerPicker
                  selectedCustomer={selectedCustomerObj}
                  onSelect={handleCustomerSelect}
                  autoFocus={!inlineCustomerOpen && !inlineVehicleOpen}
                  inputRef={customerSearchInputRef}
                />
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <Label required className="mb-0">Vehicle</Label>
                  {jobForm.customerId && (
                    <Button
                      size="xs"
                      variant="secondary"
                      onClick={() => {
                        setInlineVehicleError('')
                        setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
                        setInlineVehicleOpen(true)
                      }}
                    >
                      <Plus size={12} />
                      <span>New</span>
                    </Button>
                  )}
                </div>
                {jobForm.customerId && customerVehicles.length > 3 && (
                  <Input
                    type="text"
                    className="mb-1.5"
                    value={vehicleSearch}
                    onChange={(e) => setVehicleSearch(e.target.value)}
                    placeholder="Filter customer vehicles..."
                  />
                )}
                {!jobForm.customerId ? (
                  <div className="rounded-[8px] border border-dashed border-border px-3 py-2 text-[12px] text-muted-foreground">
                    Select or add a customer first
                  </div>
                ) : customerVehicles.length === 0 ? (
                  <div className="flex items-center justify-between rounded-[8px] border border-dashed border-border px-3 py-2 text-[12px] text-muted-foreground">
                    <span>No vehicles found for customer</span>
                    <Button
                      size="xs"
                      onClick={() => {
                        setInlineVehicleError('')
                        setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
                        setInlineVehicleOpen(true)
                      }}
                    >
                      + Add Vehicle
                    </Button>
                  </div>
                ) : (
                  <Select
                    value={jobForm.vehicleId ? String(jobForm.vehicleId) : undefined}
                    onValueChange={(nextId) => {
                      const chosen = customerVehicles.find((v) => String(v.id) === String(nextId))
                      setJobForm((prev) => ({
                        ...prev,
                        vehicleId: nextId,
                        odometer: !prev.odometer && chosen?.mileage ? String(chosen.mileage) : prev.odometer
                      }))
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select vehicle..." />
                    </SelectTrigger>
                    <SelectContent>
                      {customerVehicles.map((v) => (
                        <SelectItem key={v.id} value={String(v.id)}>
                          {v.registrationNo} — {v.make} {v.model}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <Label>Assign Mechanic</Label>
                <Select
                  value={jobForm.mechanicId ? String(jobForm.mechanicId) : '__unassigned__'}
                  onValueChange={(val) => setJobForm({ ...jobForm, mechanicId: val === '__unassigned__' ? '' : val })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="-- Assign Later / Unassigned --" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__unassigned__">-- Assign Later / Unassigned --</SelectItem>
                    {mechanics.map((m) => (
                      <SelectItem key={m.id} value={String(m.id)}>
                        {m.name} ({m.specialty}) • {m.activeWorkload} active {m.activeWorkload === 1 ? 'job' : 'jobs'}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label>Current Odometer (km)</Label>
                <Input
                  ref={odometerInputRef}
                  type="number"
                  value={jobForm.odometer}
                  onChange={(e) => setJobForm({ ...jobForm, odometer: e.target.value })}
                  placeholder="e.g. 45000"
                />
              </div>
            </div>

            <div>
              <Label required>Customer Complaint / Service Request</Label>
              <Textarea
                ref={complaintInputRef}
                rows={2}
                value={jobForm.complaint}
                onChange={(e) => setJobForm({ ...jobForm, complaint: e.target.value })}
                placeholder="Describe vehicle issues, required service items, or symptoms..."
                required
              />
            </div>

            {/* Initial Tasks */}
            <div>
              <div className="mb-2 flex items-center justify-between">
                <Label className="mb-0">Initial Service Operations / Tasks (Enter on last charge adds row)</Label>
                <Button size="sm" variant="secondary" onClick={() => handleAddTaskRow(true)}>
                  <Plus size={13} />
                  <span>Add Row</span>
                </Button>
              </div>

              <div className="space-y-2">
                {jobForm.tasks.map((t, idx) => (
                  <div key={idx} className="flex items-center gap-2.5">
                    <div className="flex-[2]">
                      <Input
                        ref={(el) => { taskDescRefs.current[idx] = el }}
                        type="text"
                        value={t.description}
                        onChange={(e) => handleTaskChange(idx, 'description', e.target.value)}
                        placeholder="e.g. Oil change, Brake pad replacement"
                      />
                    </div>
                    <div className="flex-1">
                      <Input
                        type="number"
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
                      <Button
                        size="icon"
                        variant="destructive"
                        onClick={() => handleRemoveTaskRow(idx)}
                        title="Remove task"
                      >
                        <X size={14} />
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Inline Customer Modal */}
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
              <div className="flex w-full justify-between">
                <Button variant="secondary" onClick={() => setInlineDuplicateDialog(null)} disabled={inlineSubmitting}>
                  Edit Phone
                </Button>
                <Button
                  onClick={() => handleInlineCustomerSave(null, { allowDuplicate: true })}
                  disabled={inlineSubmitting}
                >
                  Create Anyway (Shared Phone)
                </Button>
              </div>
            ) : (
              <div className="flex w-full justify-end gap-2">
                <Button variant="secondary" onClick={() => setInlineCustomerOpen(false)} disabled={inlineSubmitting}>
                  Cancel
                </Button>
                <Button
                  variant="secondary"
                  onClick={(e) => handleInlineCustomerSave(e, { keepAdding: true })}
                  disabled={inlineSubmitting}
                >
                  Save &amp; Add Another
                </Button>
                <Button type="submit" form="inline-customer-form" disabled={inlineSubmitting}>
                  {inlineSubmitting ? 'Saving...' : 'Save Customer'}
                </Button>
              </div>
            )
          }
        >
          {inlineCustomerError && (
            <Alert variant="destructive" className="mb-3">
              {inlineCustomerError}
            </Alert>
          )}

          {inlineDuplicateDialog ? (
            <div>
              <Alert variant="warning" className="mb-3 flex items-center gap-2 border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]">
                <AlertTriangle size={16} className="shrink-0" />
                <span>
                  Phone number <strong>{inlineCustomerForm.phone}</strong> is already registered. Select an existing customer below to avoid duplicates:
                </span>
              </Alert>
              <div className="flex flex-col gap-2">
                {inlineDuplicateDialog.map((dup) => (
                  <div
                    key={dup.id}
                    className="flex items-center justify-between rounded-[8px] border border-border px-3 py-2.5"
                  >
                    <div>
                      <div className="text-[13px] font-bold">{dup.fullName}</div>
                      <div className="text-[12px] text-muted-foreground">
                        {dup.phone} • {dup.vehicleCount || 0} vehicles
                      </div>
                    </div>
                    <Button
                      size="sm"
                      onClick={() => {
                        setInlineDuplicateDialog(null)
                        setInlineCustomerOpen(false)
                        handleCustomerSelect(dup)
                      }}
                    >
                      Use Existing Customer
                    </Button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form id="inline-customer-form" onSubmit={(e) => handleInlineCustomerSave(e)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <Label required>Full Name</Label>
                  <Input
                    type="text"
                    value={inlineCustomerForm.fullName}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, fullName: e.target.value })}
                    placeholder="e.g. Anura Perera"
                    autoFocus
                    required
                  />
                  {inlineCustomerFieldErrors.fullName && (
                    <div className="mt-1 text-[11px] text-[#EF4444]">{inlineCustomerFieldErrors.fullName}</div>
                  )}
                </div>
                <div>
                  <Label required>Phone</Label>
                  <Input
                    type="text"
                    value={inlineCustomerForm.phone}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, phone: e.target.value })}
                    placeholder="077 123 4567"
                    required
                  />
                  {inlineCustomerFieldErrors.phone && (
                    <div className="mt-1 text-[11px] text-[#EF4444]">{inlineCustomerFieldErrors.phone}</div>
                  )}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <Label>Email</Label>
                  <Input
                    type="email"
                    value={inlineCustomerForm.email}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, email: e.target.value })}
                    placeholder="Optional"
                  />
                  {inlineCustomerFieldErrors.email && (
                    <div className="mt-1 text-[11px] text-[#EF4444]">{inlineCustomerFieldErrors.email}</div>
                  )}
                </div>
                <div>
                  <Label>Address</Label>
                  <Input
                    type="text"
                    value={inlineCustomerForm.address}
                    onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, address: e.target.value })}
                    placeholder="Optional"
                  />
                </div>
              </div>
              <div>
                <Label>Notes</Label>
                <Input
                  type="text"
                  value={inlineCustomerForm.notes}
                  onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, notes: e.target.value })}
                  placeholder="Optional customer notes"
                />
              </div>
            </form>
          )}
        </Modal>
      )}

      {/* Inline Vehicle Modal */}
      {inlineVehicleOpen && (
        <Modal
          isOpen={true}
          title={`Quick Add Vehicle${selectedCustomerObj ? ` for ${selectedCustomerObj.fullName}` : ''}`}
          onClose={() => setInlineVehicleOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setInlineVehicleOpen(false)} disabled={inlineSubmitting}>
                Cancel
              </Button>
              <Button type="submit" form="inline-vehicle-form" disabled={inlineSubmitting}>
                {inlineSubmitting ? 'Saving...' : 'Save Vehicle'}
              </Button>
            </>
          }
        >
          {inlineVehicleError && (
            <Alert variant="destructive" className="mb-3">
              {inlineVehicleError}
            </Alert>
          )}
          <form id="inline-vehicle-form" onSubmit={handleInlineVehicleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Registration No</Label>
                <Input
                  type="text"
                  value={inlineVehicleForm.registrationNo}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, registrationNo: e.target.value.toUpperCase() })}
                  placeholder="WP CAB-1234"
                  autoFocus
                  required
                />
              </div>
              <div>
                <Label required>Make</Label>
                <Input
                  type="text"
                  value={inlineVehicleForm.make}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, make: e.target.value })}
                  placeholder="Toyota"
                  required
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Model</Label>
                <Input
                  type="text"
                  value={inlineVehicleForm.model}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, model: e.target.value })}
                  placeholder="Axio"
                  required
                />
              </div>
              <div>
                <Label>Year</Label>
                <Input
                  type="number"
                  value={inlineVehicleForm.year}
                  onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, year: e.target.value })}
                  placeholder="2018"
                />
              </div>
            </div>
            <div>
              <Label>Current Mileage (km)</Label>
              <Input
                type="number"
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
