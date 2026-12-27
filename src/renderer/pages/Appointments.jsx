import React, { useEffect, useState } from 'react'
import {
  Plus,
  ChevronLeft,
  ChevronRight,
  Calendar,
  Clock,
  ArrowRight,
  AlertTriangle,
  CheckCircle2
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { CustomerPicker, recordRecentCustomer } from '../components/CustomerPicker'
import { useConfirm } from '../components/ConfirmProvider'
import { validateCustomerInputs } from '../utils/customerValidation'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input, SearchInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
import { cn } from '@/lib/utils'

const TIME_SLOTS = [
  '08:30 AM',
  '09:30 AM',
  '10:30 AM',
  '11:30 AM',
  '01:30 PM',
  '02:30 PM',
  '03:30 PM',
  '04:30 PM'
]

const SERVICE_TYPES = [
  'Full Lubrication & Oil Change',
  'Brake System Service & Pad Replacement',
  'Periodic Full Maintenance Service',
  'Engine Tune-up & Diagnostic Scan',
  'Suspension & Steering Overhaul',
  'Electrical & Battery Inspection',
  'Cooling System & Radiator Flush',
  'Transmission / Gearbox Fluid Service',
  'General Inspection / Other'
]

const EMPTY_INLINE_CUSTOMER = {
  fullName: '',
  phone: '',
  email: '',
  address: ''
}

const EMPTY_INLINE_VEHICLE = {
  registrationNo: '',
  make: '',
  model: '',
  year: ''
}

export const Appointments = ({ onOpenJobCardWithDetails, currentUser = null, openModalTrigger = 0 }) => {
  const confirm = useConfirm()
  const todayDate = new Date()
  const [currentYear, setCurrentYear] = useState(todayDate.getFullYear())
  const [currentMonth, setCurrentMonth] = useState(todayDate.getMonth() + 1)
  const [selectedDate, setSelectedDate] = useState(todayDate.toISOString().slice(0, 10))

  const [monthAvailability, setMonthAvailability] = useState({ dates: {}, maxCapacity: 8 })
  const [appointmentsList, setAppointmentsList] = useState([])
  const [activeFilter, setActiveFilter] = useState('date')
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [activeUser, setActiveUser] = useState(currentUser)

  useEffect(() => {
    if (!activeUser && window.omega?.auth?.getCurrentUser) {
      window.omega.auth.getCurrentUser().then(setActiveUser).catch(() => {})
    }
  }, [activeUser])

  const isMechanic = activeUser?.role === 'mechanic'

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [selectedCustomerObj, setSelectedCustomerObj] = useState(null)
  const [customerVehicles, setCustomerVehicles] = useState([])
  const [bookedSlots, setBookedSlots] = useState(new Set())
  const [formData, setFormData] = useState({
    customerId: '',
    vehicleId: '',
    serviceReason: SERVICE_TYPES[0],
    appointmentDate: todayDate.toISOString().slice(0, 10),
    startTime: TIME_SLOTS[0],
    notes: ''
  })
  const [slotCheckResult, setSlotCheckResult] = useState(null)
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Inline Quick Add Customer & Vehicle state
  const [inlineCustomerOpen, setInlineCustomerOpen] = useState(false)
  const [inlineCustomerForm, setInlineCustomerForm] = useState(EMPTY_INLINE_CUSTOMER)
  const [inlineCustomerFieldErrors, setInlineCustomerFieldErrors] = useState({})
  const [inlineCustomerError, setInlineCustomerError] = useState('')
  const [inlineDuplicateDialog, setInlineDuplicateDialog] = useState(null)
  const [inlineVehicleOpen, setInlineVehicleOpen] = useState(false)
  const [inlineVehicleForm, setInlineVehicleForm] = useState(EMPTY_INLINE_VEHICLE)
  const [inlineVehicleError, setInlineVehicleError] = useState('')
  const [inlineSubmitting, setInlineSubmitting] = useState(false)

  const loadCalendarAvailability = async () => {
    try {
      const avail = await window.omega.appointments.getMonthlyAvailability(currentYear, currentMonth)
      setMonthAvailability(avail)
    } catch (err) {
      console.error('Failed to load month availability:', err)
    }
  }

  const loadAppointments = async () => {
    try {
      setLoading(true)
      const todayStr = new Date().toISOString().slice(0, 10)
      const filters = { search }

      if (activeFilter === 'date') {
        filters.date = selectedDate
      } else if (activeFilter === 'today') {
        filters.date = todayStr
      } else if (activeFilter === 'week') {
        const nextWeek = new Date()
        nextWeek.setDate(nextWeek.getDate() + 7)
        filters.startDate = todayStr
        filters.endDate = nextWeek.toISOString().slice(0, 10)
      } else if (activeFilter === 'upcoming') {
        filters.startDate = todayStr
        filters.status = 'scheduled'
      } else if (activeFilter === 'cancelled') {
        filters.status = 'cancelled'
      } else if (activeFilter === 'no_show') {
        filters.status = 'no_show'
      }

      const list = await window.omega.appointments.list(filters)
      setAppointmentsList(list)
    } catch (err) {
      console.error('Failed to load appointments:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCalendarAvailability()
  }, [currentYear, currentMonth])

  useEffect(() => {
    loadAppointments()
  }, [selectedDate, activeFilter, search])

  useEffect(() => {
    if (openModalTrigger > 0 && !isMechanic) {
      openNewAppointmentModal()
    }
  }, [openModalTrigger, isMechanic])

  const handlePrevMonth = () => {
    if (currentMonth === 1) {
      setCurrentMonth(12)
      setCurrentYear(currentYear - 1)
    } else {
      setCurrentMonth(currentMonth - 1)
    }
  }

  const handleNextMonth = () => {
    if (currentMonth === 12) {
      setCurrentMonth(1)
      setCurrentYear(currentYear + 1)
    } else {
      setCurrentMonth(currentMonth + 1)
    }
  }

  const openNewAppointmentModal = () => {
    setFormError('')
    setSlotCheckResult(null)
    setBookedSlots(new Set())
    setSelectedCustomerObj(null)
    setCustomerVehicles([])
    setInlineCustomerOpen(false)
    setInlineCustomerForm(EMPTY_INLINE_CUSTOMER)
    setInlineCustomerFieldErrors({})
    setInlineCustomerError('')
    setInlineDuplicateDialog(null)
    setInlineVehicleOpen(false)
    setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
    setInlineVehicleError('')
    setFormData({
      customerId: '',
      vehicleId: '',
      serviceReason: SERVICE_TYPES[0],
      appointmentDate: selectedDate,
      startTime: TIME_SLOTS[0],
      notes: ''
    })
    setIsModalOpen(true)
  }

  const handleCustomerSelect = async (customerObj) => {
    setInlineVehicleOpen(false)
    setInlineVehicleError('')
    if (!customerObj) {
      setSelectedCustomerObj(null)
      setCustomerVehicles([])
      setFormData((prev) => ({ ...prev, customerId: '', vehicleId: '' }))
      return
    }
    setSelectedCustomerObj(customerObj)
    setFormData((prev) => ({ ...prev, customerId: String(customerObj.id), vehicleId: '' }))
    try {
      const vehList = await window.omega.vehicles.list({ customerId: customerObj.id })
      setCustomerVehicles(vehList || [])
      if (vehList && vehList.length > 0) {
        setFormData((prev) => ({ ...prev, vehicleId: String(vehList[0].id) }))
      }
    } catch (err) {
      console.error('Failed to load vehicles for customer:', err)
    }
  }

  const handleInlineCustomerSave = async (allowDuplicate = false) => {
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
        const created = {
          id: res.id,
          fullName: res.fullName,
          phone: res.phone,
          vehicleCount: 0
        }
        setSelectedCustomerObj(created)
        setCustomerVehicles([])
        setFormData((prev) => ({ ...prev, customerId: String(res.id), vehicleId: '' }))
        toast.success('Customer added.')
      }
      setInlineDuplicateDialog(null)
      setInlineCustomerForm(EMPTY_INLINE_CUSTOMER)
      setInlineCustomerOpen(false)
    } catch (err) {
      setInlineCustomerError(err.message || 'Failed to create customer.')
    } finally {
      setInlineSubmitting(false)
    }
  }

  const handleInlineVehicleSave = async () => {
    setInlineVehicleError('')
    if (!formData.customerId) {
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
        customerId: formData.customerId
      })
      setCustomerVehicles((prev) => [created, ...prev])
      setSelectedCustomerObj((prev) =>
        prev ? { ...prev, vehicleCount: (prev.vehicleCount || 0) + 1 } : prev
      )
      setFormData((prev) => ({ ...prev, vehicleId: String(created.id) }))
      setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
      setInlineVehicleOpen(false)
      toast.success('Vehicle added.')
    } catch (err) {
      setInlineVehicleError(err.message || 'Failed to register vehicle.')
    } finally {
      setInlineSubmitting(false)
    }
  }

  // Load taken slots for the chosen appointment date and auto-pick the first free slot
  useEffect(() => {
    if (!isModalOpen || !formData.appointmentDate) return
    let active = true
    window.omega.appointments.list({ date: formData.appointmentDate })
      .then((list) => {
        if (!active) return
        const taken = new Set(
          (list || [])
            .filter((a) => a.status !== 'cancelled' && a.status !== 'no_show')
            .map((a) => a.startTime)
        )
        setBookedSlots(taken)
        setFormData((prev) => {
          if (prev.appointmentDate !== formData.appointmentDate) return prev
          if (taken.has(prev.startTime)) {
            const firstFree = TIME_SLOTS.find((s) => !taken.has(s)) || TIME_SLOTS[0]
            return firstFree !== prev.startTime ? { ...prev, startTime: firstFree } : prev
          }
          return prev
        })
      })
      .catch(() => {})
    return () => { active = false }
  }, [isModalOpen, formData.appointmentDate])

  const checkSlotRealtime = async (date, time, vehicleId = null) => {
    try {
      const check = await window.omega.appointments.checkAvailability({
        appointmentDate: date,
        startTime: time,
        vehicleId: vehicleId || formData.vehicleId || null
      })
      setSlotCheckResult(check)
    } catch (_) {}
  }

  useEffect(() => {
    if (isModalOpen && formData.appointmentDate && formData.startTime) {
      checkSlotRealtime(formData.appointmentDate, formData.startTime, formData.vehicleId)
    }
  }, [formData.appointmentDate, formData.startTime, formData.vehicleId, isModalOpen])

  const handleCreateAppointment = async (e) => {
    e.preventDefault()
    setFormError('')

    if (!formData.customerId || !formData.vehicleId) {
      setFormError('Please select a valid customer and registered vehicle.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.appointments.create(formData)
      recordRecentCustomer(formData.customerId)
      setIsModalOpen(false)
      toast.success('Appointment booked successfully.')
      loadCalendarAvailability()
      loadAppointments()
    } catch (err) {
      setFormError(err.message || 'Failed to book appointment.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCancelAppointment = async (id) => {
    const ok = await confirm({
      title: 'Cancel Appointment',
      description: 'Are you sure you want to cancel this appointment? It will free the booking capacity slot.',
      confirmText: 'Cancel Appointment',
      variant: 'destructive'
    })
    if (!ok) return
    try {
      await window.omega.appointments.updateStatus(id, 'cancelled')
      toast.success('Appointment cancelled and slot freed.')
      loadCalendarAvailability()
      loadAppointments()
    } catch (err) {
      toast.error(err.message || 'Failed to cancel appointment.')
    }
  }

  const handleNoShowAppointment = async (id) => {
    const ok = await confirm({
      title: 'Mark as No-Show',
      description: 'Mark this appointment as No-Show? This frees up the time slot capacity for other customers.',
      confirmText: 'Mark No-Show',
      variant: 'warning'
    })
    if (!ok) return
    try {
      await window.omega.appointments.updateStatus(id, 'no_show')
      toast.success('Appointment marked as No-Show.')
      loadCalendarAvailability()
      loadAppointments()
    } catch (err) {
      toast.error(err.message || 'Failed to mark appointment as no-show.')
    }
  }

  const daysInMonth = new Date(currentYear, currentMonth, 0).getDate()
  const firstDayIndex = new Date(currentYear, currentMonth - 1, 1).getDay()
  const monthName = new Date(currentYear, currentMonth - 1, 1).toLocaleString('en-GB', { month: 'long' }).toUpperCase()
  const todayStr = todayDate.toISOString().slice(0, 10)

  const selectedDateAvail = monthAvailability.dates[selectedDate] || {
    bookedCount: 0,
    maxCapacity: monthAvailability.maxCapacity || 8,
    availableSlots: monthAvailability.maxCapacity || 8,
    status: 'available'
  }

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Top action row */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5">
        <h2 className="m-0 text-[18px] font-extrabold text-foreground">
          Service Appointments &amp; Bookings
        </h2>
        {!isMechanic && (
          <Button onClick={openNewAppointmentModal}>
            <Plus size={15} />
            <span>New Appointment Booking</span>
          </Button>
        )}
      </div>

      {/* Two Column Layout: Left Month Calendar, Right Schedule */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[360px_1fr]">
        {/* Left Column: Monthly Availability Calendar */}
        <Card>
          <CardContent className="p-5">
            <div className="mb-4 flex items-center justify-between">
              <Button size="icon" variant="secondary" onClick={handlePrevMonth}>
                <ChevronLeft size={16} />
              </Button>
              <span className="text-[14px] font-extrabold tracking-[0.5px] text-foreground">
                {monthName} {currentYear}
              </span>
              <Button size="icon" variant="secondary" onClick={handleNextMonth}>
                <ChevronRight size={16} />
              </Button>
            </div>

            {/* Day of week headers & days */}
            <div className="grid grid-cols-7 gap-1.5">
              {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
                <div
                  key={d}
                  className="py-1.5 text-center text-[11px] font-bold uppercase text-muted-foreground"
                >
                  {d}
                </div>
              ))}

              {Array.from({ length: firstDayIndex }).map((_, idx) => (
                <div
                  key={`empty-${idx}`}
                  className="min-h-[48px] rounded-[10px] border border-border bg-card opacity-35"
                />
              ))}

              {Array.from({ length: daysInMonth }).map((_, idx) => {
                const day = idx + 1
                const dayStr = `${currentYear}-${String(currentMonth).padStart(2, '0')}-${String(day).padStart(2, '0')}`
                const dayInfo = monthAvailability.dates[dayStr]
                const isSelected = selectedDate === dayStr
                const isToday = todayStr === dayStr

                const maxCapacity = dayInfo?.maxCapacity || monthAvailability.maxCapacity || 8
                const bookedCount = dayInfo?.bookedCount || 0
                const availableSlots = Math.max(0, maxCapacity - bookedCount)
                const percent = maxCapacity > 0 ? Math.min(100, Math.round((bookedCount / maxCapacity) * 100)) : 0

                let stateClasses = 'bg-card border-border text-foreground'
                let pillClass = 'text-text-light'
                let stateText = 'Free'
                let barColor = ''
                let tooltip = `${dayStr} • 0/${maxCapacity} booked • All ${maxCapacity} slots free`

                if (bookedCount >= maxCapacity || dayInfo?.status === 'full') {
                  stateClasses = 'bg-danger-bg border-danger/40 text-danger-foreground'
                  pillClass = 'text-danger-foreground'
                  stateText = 'Full'
                  barColor = 'bg-danger'
                  tooltip = `${dayStr} • ${bookedCount}/${maxCapacity} booked • Full capacity (0 slots left)`
                } else if (bookedCount >= Math.ceil(maxCapacity / 2) || dayInfo?.status === 'limited') {
                  stateClasses = 'bg-warning-bg border-warning/40 text-warning-foreground'
                  pillClass = 'text-warning-foreground'
                  stateText = `${availableSlots} left`
                  barColor = 'bg-warning'
                  tooltip = `${dayStr} • ${bookedCount}/${maxCapacity} booked • ${availableSlots} slot${availableSlots === 1 ? '' : 's'} left`
                } else if (bookedCount > 0) {
                  stateClasses = 'bg-success-bg border-success/40 text-success-foreground'
                  pillClass = 'text-success-foreground'
                  stateText = `${availableSlots} left`
                  barColor = 'bg-success'
                  tooltip = `${dayStr} • ${bookedCount}/${maxCapacity} booked • ${availableSlots} slot${availableSlots === 1 ? '' : 's'} left`
                }

                return (
                  <button
                    key={dayStr}
                    type="button"
                    title={tooltip}
                    onClick={() => {
                      setSelectedDate(dayStr)
                      setActiveFilter('date')
                    }}
                    className={cn(
                      'relative flex min-h-[48px] flex-col items-center justify-center overflow-hidden rounded-[10px] border p-1 transition-all hover:-translate-y-px hover:border-primary',
                      stateClasses,
                      isToday && 'border-2 border-foreground font-bold',
                      isSelected && 'outline-[2.5px] outline-primary shadow-[0_0_0_4px_var(--accent)] font-bold'
                    )}
                  >
                    <span className="text-[13px] font-semibold">{day}</span>
                    <span className={cn('mt-0.5 text-[9px] font-bold', pillClass)}>
                      {stateText}
                    </span>
                    {bookedCount > 0 && (
                      <div className="absolute inset-x-0 bottom-0 h-[3px] overflow-hidden bg-black/8">
                        <div
                          className={cn('h-full transition-all duration-300', barColor)}
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    )}
                  </button>
                )
              })}
            </div>

            {/* Calendar Status Legend */}
            <div className="mt-4 grid grid-cols-4 items-center gap-1 border-t border-border-subtle pt-3 text-[10px] text-muted-foreground">
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-[2px] border border-border bg-white" />
                <span>Free</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-[2px] bg-success" />
                <span>Available</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-[2px] bg-warning" />
                <span>Limited</span>
              </div>
              <div className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-[2px] bg-danger" />
                <span>Full</span>
              </div>
            </div>

            {/* Selected Date Summary Box */}
            <div className="mt-4 rounded-[10px] border border-border bg-background p-3">
              <div className="text-[11px] font-semibold uppercase text-muted-foreground">
                Selected Date Availability
              </div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 text-[14px] font-extrabold text-foreground">
                <Calendar size={14} />
                <span>{selectedDate}</span>
              </div>
              <div className="mt-2 flex justify-between text-[12px]">
                <span>
                  Booked: <strong>{selectedDateAvail.bookedCount} / {selectedDateAvail.maxCapacity}</strong>
                </span>
                <span className={cn('font-bold', selectedDateAvail.availableSlots > 0 ? 'text-success' : 'text-danger')}>
                  {selectedDateAvail.availableSlots} slots free
                </span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Right Column: Schedule & Bookings Table */}
        <div>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <FilterChip active={activeFilter === 'date'} onClick={() => setActiveFilter('date')}>
                Selected Date ({selectedDate})
              </FilterChip>
              <FilterChip active={activeFilter === 'today'} onClick={() => setActiveFilter('today')}>
                Today
              </FilterChip>
              <FilterChip active={activeFilter === 'week'} onClick={() => setActiveFilter('week')}>
                Next 7 Days
              </FilterChip>
              <FilterChip active={activeFilter === 'upcoming'} onClick={() => setActiveFilter('upcoming')}>
                All Scheduled
              </FilterChip>
              <FilterChip active={activeFilter === 'cancelled'} onClick={() => setActiveFilter('cancelled')}>
                Cancelled
              </FilterChip>
              <FilterChip active={activeFilter === 'no_show'} onClick={() => setActiveFilter('no_show')}>
                No-Show
              </FilterChip>
            </div>

            <SearchInput
              containerClassName="max-w-[240px]"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search appointments..."
            />
          </div>

          <Card className="overflow-hidden">
            {loading ? (
              <div className="space-y-3 p-6">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-3/4" />
              </div>
            ) : appointmentsList.length === 0 ? (
              <div className="p-9 text-center text-[13px] text-muted-foreground">
                No appointments found for this filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Time Slot</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Vehicle</TableHead>
                      <TableHead>Service Reason</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {appointmentsList.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell>
                          <div className="inline-flex items-center gap-1 font-extrabold text-primary">
                            <Clock size={13} />
                            <span>{a.startTime}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">{a.appointmentDate}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-semibold">{a.customerName}</div>
                          <div className="text-[11px] text-muted-foreground">{a.customerPhone}</div>
                        </TableCell>
                        <TableCell>
                          <div className="font-bold">{a.registrationNo}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {a.vehicleMake} {a.vehicleModel}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-[200px]">{a.serviceReason}</TableCell>
                        <TableCell><Badge status={a.status} /></TableCell>
                        <TableCell>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {!isMechanic && a.status === 'scheduled' && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => onOpenJobCardWithDetails({
                                    customerId: a.customerId,
                                    vehicleId: a.vehicleId,
                                    appointmentId: a.id,
                                    complaint: a.serviceReason
                                  })}
                                >
                                  <span>Open Job</span>
                                  <ArrowRight size={13} />
                                </Button>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => handleNoShowAppointment(a.id)}
                                  title="Mark customer as No-Show"
                                >
                                  No-Show
                                </Button>
                                <Button
                                  size="sm"
                                  variant="destructive"
                                  onClick={() => handleCancelAppointment(a.id)}
                                >
                                  Cancel
                                </Button>
                              </>
                            )}
                            {a.linkedJobNo && (
                              <span className="text-[11px] font-semibold text-primary">
                                Job: {a.linkedJobNo}
                              </span>
                            )}
                            {isMechanic && a.status === 'scheduled' && (
                              <span className="text-[11px] text-muted-foreground">Scheduled</span>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </div>
      </div>

      {/* New Appointment Modal */}
      {isModalOpen && (
        <Modal
          isOpen={true}
          title="New Service Appointment Booking"
          onClose={() => setIsModalOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsModalOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                onClick={handleCreateAppointment}
                disabled={
                  isSubmitting ||
                  (slotCheckResult && !slotCheckResult.available) ||
                  bookedSlots.size >= TIME_SLOTS.length
                }
              >
                {isSubmitting ? 'Confirming...' : 'Confirm Appointment'}
              </Button>
            </>
          }
        >
          {formError && (
            <Alert variant="destructive" className="mb-3.5">
              {formError}
            </Alert>
          )}

          {slotCheckResult && !slotCheckResult.available && (
            <Alert variant="destructive" className="mb-3.5 flex items-center gap-2">
              <AlertTriangle size={16} className="shrink-0" />
              <span>{slotCheckResult.reason}</span>
            </Alert>
          )}

          {slotCheckResult && slotCheckResult.available && (
            <Alert variant="success" className="mb-3.5 flex items-center gap-2 py-2">
              <CheckCircle2 size={16} className="shrink-0" />
              <span>
                Time slot is available. ({slotCheckResult.availableSlots} of {slotCheckResult.maxCapacity} slots free today)
              </span>
            </Alert>
          )}

          <form onSubmit={handleCreateAppointment} className="space-y-4">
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
                    setInlineCustomerOpen((prev) => !prev)
                  }}
                >
                  <Plus size={11} />
                  <span>{inlineCustomerOpen ? 'Close' : 'New'}</span>
                </Button>
              </div>
              <CustomerPicker
                selectedCustomer={selectedCustomerObj}
                onSelect={handleCustomerSelect}
                autoFocus={!inlineCustomerOpen && !inlineVehicleOpen}
              />

              {inlineCustomerOpen && (
                <div className="mt-2 rounded-[10px] border border-border bg-background p-3">
                  <div className="mb-2 text-[12px] font-bold text-foreground">Quick Add Customer</div>
                  {inlineCustomerError && (
                    <Alert variant="destructive" className="mb-2.5 py-2 text-[11px]">
                      {inlineCustomerError}
                    </Alert>
                  )}
                  {inlineDuplicateDialog ? (
                    <div className="space-y-2">
                      <Alert variant="warning" className="flex items-center gap-2 border-[#FCD34D] bg-[#FEF3C7] py-2 text-[11px] text-[#92400E]">
                        <AlertTriangle size={14} className="shrink-0" />
                        <span>
                          Phone <strong>{inlineCustomerForm.phone}</strong> is already registered. Choose an existing customer or save anyway:
                        </span>
                      </Alert>
                      {inlineDuplicateDialog.map((dup) => (
                        <div
                          key={dup.id}
                          className="flex items-center justify-between rounded-[6px] border border-border bg-card px-2.5 py-2 text-[12px]"
                        >
                          <div>
                            <div className="font-bold">{dup.fullName}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {dup.phone} • {dup.vehicleCount || 0} vehicles
                            </div>
                          </div>
                          <Button
                            size="xs"
                            onClick={() => {
                              setInlineDuplicateDialog(null)
                              setInlineCustomerOpen(false)
                              handleCustomerSelect(dup)
                            }}
                          >
                            Use Existing
                          </Button>
                        </div>
                      ))}
                      <div className="flex justify-end gap-1.5 pt-1">
                        <Button size="xs" variant="secondary" onClick={() => setInlineDuplicateDialog(null)} disabled={inlineSubmitting}>
                          Edit Phone
                        </Button>
                        <Button size="xs" onClick={() => handleInlineCustomerSave(true)} disabled={inlineSubmitting}>
                          Create Anyway
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Input
                            type="text"
                            className="h-8 text-[12px]"
                            value={inlineCustomerForm.fullName}
                            onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, fullName: e.target.value })}
                            placeholder="Full Name *"
                          />
                          {inlineCustomerFieldErrors.fullName && (
                            <div className="mt-0.5 text-[10px] text-[#EF4444]">{inlineCustomerFieldErrors.fullName}</div>
                          )}
                        </div>
                        <div>
                          <Input
                            type="text"
                            className="h-8 text-[12px]"
                            value={inlineCustomerForm.phone}
                            onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, phone: e.target.value })}
                            placeholder="Phone *"
                          />
                          {inlineCustomerFieldErrors.phone && (
                            <div className="mt-0.5 text-[10px] text-[#EF4444]">{inlineCustomerFieldErrors.phone}</div>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <Input
                            type="email"
                            className="h-8 text-[12px]"
                            value={inlineCustomerForm.email}
                            onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, email: e.target.value })}
                            placeholder="Email (optional)"
                          />
                          {inlineCustomerFieldErrors.email && (
                            <div className="mt-0.5 text-[10px] text-[#EF4444]">{inlineCustomerFieldErrors.email}</div>
                          )}
                        </div>
                        <Input
                          type="text"
                          className="h-8 text-[12px]"
                          value={inlineCustomerForm.address}
                          onChange={(e) => setInlineCustomerForm({ ...inlineCustomerForm, address: e.target.value })}
                          placeholder="Address (optional)"
                        />
                      </div>
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="xs"
                          variant="secondary"
                          onClick={() => setInlineCustomerOpen(false)}
                          disabled={inlineSubmitting}
                        >
                          Cancel
                        </Button>
                        <Button
                          size="xs"
                          onClick={() => handleInlineCustomerSave(false)}
                          disabled={inlineSubmitting}
                        >
                          {inlineSubmitting ? 'Saving...' : 'Save Customer'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <Label required className="mb-0">Vehicle</Label>
                {formData.customerId && (
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => {
                      setInlineVehicleError('')
                      setInlineVehicleForm(EMPTY_INLINE_VEHICLE)
                      setInlineVehicleOpen((prev) => !prev)
                    }}
                  >
                    <Plus size={11} />
                    <span>{inlineVehicleOpen ? 'Close' : 'New'}</span>
                  </Button>
                )}
              </div>

              {!formData.customerId ? (
                <div className="rounded-[8px] border border-dashed border-border px-3 py-2 text-[12px] text-muted-foreground">
                  Select or add a customer first
                </div>
              ) : customerVehicles.length === 0 ? (
                <div className="flex items-center justify-between rounded-[8px] border border-dashed border-border px-3 py-2 text-[12px] text-muted-foreground">
                  <span>No vehicles found for selected customer</span>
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
                  value={formData.vehicleId ? String(formData.vehicleId) : undefined}
                  onValueChange={(val) => setFormData({ ...formData, vehicleId: val })}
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

              {inlineVehicleOpen && formData.customerId && (
                <div className="mt-2 rounded-[10px] border border-border bg-background p-3">
                  <div className="mb-2 text-[12px] font-bold text-foreground">Quick Add Vehicle</div>
                  {inlineVehicleError && (
                    <Alert variant="destructive" className="mb-2.5 py-2 text-[11px]">
                      {inlineVehicleError}
                    </Alert>
                  )}
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="text"
                        className="h-8 text-[12px]"
                        value={inlineVehicleForm.registrationNo}
                        onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, registrationNo: e.target.value.toUpperCase() })}
                        placeholder="Registration No *"
                      />
                      <Input
                        type="text"
                        className="h-8 text-[12px]"
                        value={inlineVehicleForm.make}
                        onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, make: e.target.value })}
                        placeholder="Make * (e.g. Toyota)"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        type="text"
                        className="h-8 text-[12px]"
                        value={inlineVehicleForm.model}
                        onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, model: e.target.value })}
                        placeholder="Model * (e.g. Axio)"
                      />
                      <Input
                        type="number"
                        className="h-8 text-[12px]"
                        value={inlineVehicleForm.year}
                        onChange={(e) => setInlineVehicleForm({ ...inlineVehicleForm, year: e.target.value })}
                        placeholder="Year (optional)"
                      />
                    </div>
                    <div className="flex justify-end gap-1.5">
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => setInlineVehicleOpen(false)}
                        disabled={inlineSubmitting}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="xs"
                        onClick={handleInlineVehicleSave}
                        disabled={inlineSubmitting}
                      >
                        {inlineSubmitting ? 'Saving...' : 'Save Vehicle'}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div>
              <Label required>Service Type / Reason</Label>
              <Select
                value={formData.serviceReason}
                onValueChange={(val) => setFormData({ ...formData, serviceReason: val })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SERVICE_TYPES.map((st) => (
                    <SelectItem key={st} value={st}>{st}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Appointment Date</Label>
                <Input
                  type="date"
                  min={new Date().toISOString().split('T')[0]}
                  value={formData.appointmentDate}
                  onChange={(e) => setFormData({ ...formData, appointmentDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label required>Time Slot</Label>
                <Select
                  value={formData.startTime}
                  onValueChange={(val) => setFormData({ ...formData, startTime: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TIME_SLOTS.map((slot) => {
                      const isBooked = bookedSlots.has(slot)
                      return (
                        <SelectItem key={slot} value={slot} disabled={isBooked}>
                          {isBooked ? `${slot} (Booked)` : slot}
                        </SelectItem>
                      )
                    })}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label>Customer Notes / Special Instructions</Label>
              <Textarea
                rows={2}
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Optional customer complaints or special notes"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
