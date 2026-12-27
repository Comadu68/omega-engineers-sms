import React, { useEffect, useState } from 'react'
import {
  Plus,
  ArrowRight,
  Pencil,
  Trash2,
  AlertTriangle,
  Phone,
  Mail,
  Car,
  ClipboardList,
  MapPin
} from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { useConfirm } from '../components/ConfirmProvider'
import { canPerformAction } from '../utils/actionPermissions'
import { validateCustomerInputs } from '../utils/customerValidation'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, SearchInput } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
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

const VEHICLE_TYPES = [
  'Sedan / Car',
  'SUV / Crossover',
  'Hatchback',
  'Van / MPV',
  'Pickup / Lorry',
  'Motorcycle',
  'Other'
]

const EMPTY_VEHICLE_FORM = {
  registrationNo: '',
  make: '',
  model: '',
  year: '',
  vehicleType: 'Sedan / Car',
  engineNo: '',
  chassisNo: '',
  mileage: '',
  notes: ''
}

export const Customers = ({ onNavigateToJob, currentUser = null }) => {
  const confirm = useConfirm()
  const [activeUser, setActiveUser] = useState(currentUser)
  const [customers, setCustomers] = useState([])
  const [search, setSearch] = useState('')
  const [loading, setLoading] = useState(true)

  const [isAddCustomerOpen, setIsAddCustomerOpen] = useState(false)
  const [isVehicleModalOpen, setIsVehicleModalOpen] = useState(false)
  const [editingVehicle, setEditingVehicle] = useState(null)
  const [selectedCustomer, setSelectedCustomer] = useState(null)
  const [customerDetail, setCustomerDetail] = useState(null)
  const [editingCustomer, setEditingCustomer] = useState(null)

  const [customerForm, setCustomerForm] = useState({
    fullName: '',
    phone: '',
    alternatePhone: '',
    email: '',
    address: '',
    notes: ''
  })

  const [vehicleForm, setVehicleForm] = useState(EMPTY_VEHICLE_FORM)
  const [formError, setFormError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [duplicateDialog, setDuplicateDialog] = useState(null)

  useEffect(() => {
    if (currentUser) {
      setActiveUser(currentUser)
    } else if (!activeUser && window.omega?.auth?.getCurrentUser) {
      window.omega.auth.getCurrentUser().then(setActiveUser).catch(() => {})
    }
  }, [currentUser])

  const canEdit = canPerformAction(activeUser, 'customers.create')
  const canDeleteVehicle = canPerformAction(activeUser, 'vehicles.delete')

  const loadCustomers = async () => {
    try {
      setLoading(true)
      const data = await window.omega.customers.list({ search })
      setCustomers(data)
    } catch (err) {
      console.error('Failed to load customers:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCustomers()
  }, [search])

  const openCustomerDetail = async (customerId) => {
    try {
      const data = await window.omega.customers.get(customerId)
      setCustomerDetail(data)
      setSelectedCustomer(customerId)
    } catch (err) {
      console.error('Failed to load customer detail:', err)
    }
  }

  const handleCreateCustomer = async (e, allowDuplicate = false) => {
    if (e && e.preventDefault) e.preventDefault()
    setFormError('')
    setFieldErrors({})

    const errs = validateCustomerInputs(customerForm)
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs)
      setFormError('Please correct the validation errors highlighted below.')
      return
    }

    try {
      setIsSubmitting(true)
      const payload = { ...customerForm, allowDuplicatePhone: allowDuplicate }
      const res = await window.omega.customers.create(payload)

      if (res?.duplicateWarning) {
        setDuplicateDialog({
          duplicates: res.duplicates || [],
          phone: customerForm.phone,
          isEdit: false,
          formPayload: { ...customerForm }
        })
        return
      }

      setIsAddCustomerOpen(false)
      setDuplicateDialog(null)
      setCustomerForm({ fullName: '', phone: '', alternatePhone: '', email: '', address: '', notes: '' })
      toast.success('Customer saved.')
      await loadCustomers()
      if (res?.id) {
        openCustomerDetail(res.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to create customer.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateCustomer = async (e, allowDuplicate = false) => {
    if (e && e.preventDefault) e.preventDefault()
    setFormError('')
    setFieldErrors({})

    const errs = validateCustomerInputs(customerForm)
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs)
      setFormError('Please correct the validation errors highlighted below.')
      return
    }

    try {
      setIsSubmitting(true)
      const payload = { ...customerForm, allowDuplicatePhone: allowDuplicate }
      const res = await window.omega.customers.update(editingCustomer.id, payload)

      if (res?.duplicateWarning) {
        setDuplicateDialog({
          duplicates: res.duplicates || [],
          phone: customerForm.phone,
          isEdit: true,
          editingId: editingCustomer.id,
          formPayload: { ...customerForm }
        })
        return
      }

      setEditingCustomer(null)
      setDuplicateDialog(null)
      toast.success('Customer information updated.')
      await loadCustomers()
      if (editingCustomer?.id) {
        openCustomerDetail(editingCustomer.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to update customer.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const openAddVehicleModal = () => {
    setFormError('')
    setEditingVehicle(null)
    setVehicleForm(EMPTY_VEHICLE_FORM)
    setIsVehicleModalOpen(true)
  }

  const openEditVehicleModal = (v) => {
    setFormError('')
    setEditingVehicle(v)
    setVehicleForm({
      registrationNo: v.registrationNo || '',
      make: v.make || '',
      model: v.model || '',
      year: v.year ? String(v.year) : '',
      vehicleType: v.vehicleType || 'Sedan / Car',
      engineNo: v.engineNo || '',
      chassisNo: v.chassisNo || '',
      mileage: v.mileage !== null && v.mileage !== undefined ? String(v.mileage) : '',
      notes: v.notes || ''
    })
    setIsVehicleModalOpen(true)
  }

  const handleSaveVehicle = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!vehicleForm.registrationNo.trim()) {
      setFormError('Vehicle Registration Number is required.')
      return
    }

    try {
      setIsSubmitting(true)
      if (editingVehicle) {
        await window.omega.vehicles.update(editingVehicle.id, vehicleForm)
        toast.success('Vehicle updated.')
      } else {
        await window.omega.vehicles.create({
          ...vehicleForm,
          customerId: customerDetail.id
        })
        toast.success('Vehicle registered.')
      }
      setIsVehicleModalOpen(false)
      setEditingVehicle(null)
      setVehicleForm(EMPTY_VEHICLE_FORM)
      loadCustomers()
      openCustomerDetail(customerDetail.id)
    } catch (err) {
      setFormError(err.message || (editingVehicle ? 'Failed to update vehicle.' : 'Failed to add vehicle.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleDeleteVehicle = async (v) => {
    const ok = await confirm({
      title: `Delete Vehicle ${v.registrationNo}?`,
      description: `Delete vehicle ${v.registrationNo}? This is only possible if no job cards exist.`,
      confirmText: 'Delete Vehicle',
      variant: 'destructive'
    })
    if (!ok) return
    try {
      await window.omega.vehicles.remove(v.id)
      toast.success(`Vehicle ${v.registrationNo} deleted.`)
      loadCustomers()
      openCustomerDetail(customerDetail.id)
    } catch (err) {
      toast.error(err.message || 'Cannot delete vehicle.')
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5">
        <SearchInput
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by customer name, phone, or vehicle no..."
        />
        {canEdit && (
          <Button
            onClick={() => {
              setFormError('')
              setFieldErrors({})
              setCustomerForm({ fullName: '', phone: '', alternatePhone: '', email: '', address: '', notes: '' })
              setIsAddCustomerOpen(true)
            }}
          >
            <Plus size={15} />
            <span>Add New Customer</span>
          </Button>
        )}
      </div>

      {/* Main Table */}
      <Card className="overflow-hidden">
        {loading ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-2/3" />
          </div>
        ) : customers.length === 0 ? (
          <div className="p-9 text-center text-[13px] text-muted-foreground">
            {search
              ? 'No customers found matching your search.'
              : canEdit
                ? 'No customer records yet. Click "+ Add New Customer" to start.'
                : 'No customer records found.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Customer Name</TableHead>
                  <TableHead>Phone Number</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Address</TableHead>
                  <TableHead>Vehicles</TableHead>
                  <TableHead>Jobs History</TableHead>
                  <TableHead>Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {customers.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell>
                      <div className="font-bold text-foreground">{c.fullName}</div>
                      {c.notes && <div className="text-[11px] text-muted-foreground">{c.notes}</div>}
                    </TableCell>
                    <TableCell>
                      <div className="font-semibold">{c.phone}</div>
                      {c.alternatePhone && (
                        <div className="text-[11px] text-muted-foreground">Alt: {c.alternatePhone}</div>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">{c.email || '—'}</TableCell>
                    <TableCell className="text-muted-foreground">{c.address || '—'}</TableCell>
                    <TableCell>
                      <span className="font-bold text-primary">
                        {c.vehicleCount} {c.vehicleCount === 1 ? 'vehicle' : 'vehicles'}
                      </span>
                    </TableCell>
                    <TableCell>
                      <span className="font-semibold">{c.jobCount} jobs</span>
                      {c.lastServiceDate && (
                        <div className="text-[10px] text-muted-foreground">
                          Last: {c.lastServiceDate.slice(0, 10)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <Button size="sm" variant="secondary" onClick={() => openCustomerDetail(c.id)}>
                        <span>View Profile</span>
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

      {/* Customer Detail Modal */}
      {customerDetail && (
        <Modal
          isOpen={true}
          title={`Customer Profile: ${customerDetail.fullName}`}
          size="lg"
          onClose={() => {
            setCustomerDetail(null)
            setSelectedCustomer(null)
          }}
          footer={
            canEdit ? (
              <div className="flex w-full justify-between">
                <Button
                  variant="secondary"
                  onClick={() => {
                    setFormError('')
                    setFieldErrors({})
                    setEditingCustomer(customerDetail)
                    setCustomerForm({
                      fullName: customerDetail.fullName,
                      phone: customerDetail.phone,
                      alternatePhone: customerDetail.alternatePhone || '',
                      email: customerDetail.email || '',
                      address: customerDetail.address || '',
                      notes: customerDetail.notes || ''
                    })
                  }}
                >
                  <Pencil size={13} />
                  <span>Edit Contact Info</span>
                </Button>
                <Button onClick={openAddVehicleModal}>
                  <Plus size={15} />
                  <span>Register New Vehicle</span>
                </Button>
              </div>
            ) : (
              <div className="flex w-full items-center justify-between">
                <span className="text-[12px] text-muted-foreground">
                  View-only access for your role
                </span>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setCustomerDetail(null)
                    setSelectedCustomer(null)
                  }}
                >
                  Close
                </Button>
              </div>
            )
          }
        >
          <div className="space-y-5">
            {/* Contact Info Grid */}
            <div className="grid grid-cols-2 gap-3.5 rounded-[10px] bg-background p-3.5 sm:grid-cols-4">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">PHONE</div>
                <div className="text-[13px] font-bold">{customerDetail.phone}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">ALT PHONE</div>
                <div className="text-[13px]">{customerDetail.alternatePhone || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">EMAIL</div>
                <div className="truncate text-[13px]">{customerDetail.email || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">ADDRESS</div>
                <div className="text-[13px]">{customerDetail.address || '—'}</div>
              </div>
            </div>

            {/* Registered Vehicles */}
            <div>
              <h4 className="m-0 mb-2.5 text-[14px] font-bold text-foreground">
                Registered Vehicles ({customerDetail.vehicles?.length || 0})
              </h4>
              {customerDetail.vehicles?.length === 0 ? (
                <p className="m-0 rounded-[8px] border border-dashed border-border bg-[#FAFBFD] p-3 text-[12px] text-muted-foreground">
                  No vehicles registered for this customer yet.
                </p>
              ) : (
                <div className="grid grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3">
                  {customerDetail.vehicles.map((v) => (
                    <div
                      key={v.id}
                      className="rounded-[10px] border border-border bg-card p-3 shadow-2xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[14px] font-extrabold text-primary">
                          {v.registrationNo}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] text-muted-foreground">{v.year || ''}</span>
                          {canEdit && (
                            <Button
                              size="icon-sm"
                              variant="secondary"
                              className="h-6 w-6"
                              title="Edit vehicle"
                              onClick={() => openEditVehicleModal(v)}
                            >
                              <Pencil size={11} />
                            </Button>
                          )}
                          {canDeleteVehicle && (
                            <Button
                              size="icon-sm"
                              variant="destructive"
                              className="h-6 w-6"
                              title="Delete vehicle"
                              onClick={() => handleDeleteVehicle(v)}
                            >
                              <Trash2 size={11} />
                            </Button>
                          )}
                        </div>
                      </div>
                      <div className="mt-1 text-[13px] font-semibold">
                        {v.make} {v.model}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Type: {v.vehicleType || 'Car'} {v.mileage ? `• ${v.mileage.toLocaleString()} km` : ''}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Service & Job Card History */}
            <div>
              <h4 className="m-0 mb-2.5 text-[14px] font-bold text-foreground">
                Service &amp; Job History
              </h4>
              {customerDetail.jobHistory?.length === 0 ? (
                <p className="m-0 text-[12px] text-muted-foreground">
                  No service records found.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Job ID</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead>Complaint / Request</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Invoice Total</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {customerDetail.jobHistory.map((j) => (
                        <TableRow
                          key={j.id}
                          className={onNavigateToJob ? 'cursor-pointer' : undefined}
                          title={onNavigateToJob ? 'Click to open Job Card' : undefined}
                          onClick={() => {
                            if (onNavigateToJob) {
                              setCustomerDetail(null)
                              setSelectedCustomer(null)
                              onNavigateToJob(j.id)
                            }
                          }}
                        >
                          <TableCell className={cn('font-bold', onNavigateToJob && 'text-primary')}>
                            {j.jobNo}
                          </TableCell>
                          <TableCell>{j.registrationNo} ({j.vehicleModel})</TableCell>
                          <TableCell className="max-w-[200px] truncate">{j.complaint}</TableCell>
                          <TableCell><Badge status={j.status} /></TableCell>
                          <TableCell className="font-bold">
                            Rs. {j.invoiceTotal ? j.invoiceTotal.toLocaleString() : '—'}
                          </TableCell>
                          <TableCell>{j.openedAt ? j.openedAt.slice(0, 10) : '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Edit Customer Modal */}
      {(isAddCustomerOpen || editingCustomer) && (
        <Modal
          isOpen={true}
          title={editingCustomer ? 'Edit Customer Information' : 'Add New Customer'}
          onClose={() => {
            setIsAddCustomerOpen(false)
            setEditingCustomer(null)
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsAddCustomerOpen(false)
                  setEditingCustomer(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                onClick={editingCustomer ? handleUpdateCustomer : handleCreateCustomer}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : (editingCustomer ? 'Update Customer' : 'Save Customer')}
              </Button>
            </>
          }
        >
          {formError && (
            <Alert variant="destructive" className="mb-3.5">
              {formError}
            </Alert>
          )}
          <form onSubmit={editingCustomer ? handleUpdateCustomer : handleCreateCustomer} className="space-y-4">
            <div>
              <Label required>Full Name (Sinhala or English)</Label>
              <Input
                type="text"
                value={customerForm.fullName}
                onChange={(e) => {
                  setCustomerForm({ ...customerForm, fullName: e.target.value })
                  if (fieldErrors.fullName) setFieldErrors({ ...fieldErrors, fullName: '' })
                }}
                placeholder="e.g. Anura Perera or කමල් පෙරේරා"
                required
                autoFocus
                className={fieldErrors.fullName ? 'border-[#EF4444]' : undefined}
              />
              {fieldErrors.fullName && (
                <div className="mt-1 text-[11px] text-[#EF4444]">{fieldErrors.fullName}</div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Primary Phone</Label>
                <Input
                  type="text"
                  value={customerForm.phone}
                  onChange={(e) => {
                    setCustomerForm({ ...customerForm, phone: e.target.value })
                    if (fieldErrors.phone) setFieldErrors({ ...fieldErrors, phone: '' })
                  }}
                  placeholder="e.g. 077 123 4567 or +94 77 123 4567"
                  required
                  className={fieldErrors.phone ? 'border-[#EF4444]' : undefined}
                />
                {fieldErrors.phone && (
                  <div className="mt-1 text-[11px] text-[#EF4444]">{fieldErrors.phone}</div>
                )}
              </div>
              <div>
                <Label>Alternate Phone</Label>
                <Input
                  type="text"
                  value={customerForm.alternatePhone}
                  onChange={(e) => {
                    setCustomerForm({ ...customerForm, alternatePhone: e.target.value })
                    if (fieldErrors.alternatePhone) setFieldErrors({ ...fieldErrors, alternatePhone: '' })
                  }}
                  placeholder="e.g. 011 234 5678"
                  className={fieldErrors.alternatePhone ? 'border-[#EF4444]' : undefined}
                />
                {fieldErrors.alternatePhone && (
                  <div className="mt-1 text-[11px] text-[#EF4444]">{fieldErrors.alternatePhone}</div>
                )}
              </div>
            </div>

            <div>
              <Label>Email Address</Label>
              <Input
                type="email"
                value={customerForm.email}
                onChange={(e) => {
                  setCustomerForm({ ...customerForm, email: e.target.value })
                  if (fieldErrors.email) setFieldErrors({ ...fieldErrors, email: '' })
                }}
                placeholder="e.g. customer@example.com"
                className={fieldErrors.email ? 'border-[#EF4444]' : undefined}
              />
              {fieldErrors.email && (
                <div className="mt-1 text-[11px] text-[#EF4444]">{fieldErrors.email}</div>
              )}
            </div>

            <div>
              <Label>Address</Label>
              <Input
                type="text"
                value={customerForm.address}
                onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                placeholder="e.g. 45 Temple Road, Mount Lavinia"
              />
            </div>

            <div>
              <Label>Notes</Label>
              <Textarea
                rows={2}
                value={customerForm.notes}
                onChange={(e) => setCustomerForm({ ...customerForm, notes: e.target.value })}
                placeholder="Optional customer preferences or notes"
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Duplicate Customer Phone Warning Modal */}
      {duplicateDialog && (
        <Modal
          isOpen={true}
          size="lg"
          title={
            <span className="inline-flex items-center gap-2">
              <AlertTriangle size={18} className="text-[#D97706]" />
              <span>Phone Number Already Registered</span>
            </span>
          }
          onClose={() => setDuplicateDialog(null)}
          footer={
            <div className="flex w-full items-center justify-between">
              <Button variant="secondary" onClick={() => setDuplicateDialog(null)} disabled={isSubmitting}>
                Cancel &amp; Edit Phone
              </Button>
              <Button
                variant="warning"
                onClick={() => {
                  if (duplicateDialog.isEdit) {
                    handleUpdateCustomer(null, true)
                  } else {
                    handleCreateCustomer(null, true)
                  }
                }}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Create / Save Anyway (Shared Phone)'}
              </Button>
            </div>
          }
        >
          <div>
            <Alert variant="warning" className="mb-4 border-[#FCD34D] bg-[#FEF3C7] text-[13px] text-[#92400E]">
              <strong>Notice:</strong> The primary phone number{' '}
              <strong>{duplicateDialog.phone}</strong> is already registered to existing customer record(s).
              <div className="mt-1 text-[12px]">
                • To avoid creating duplicate records, choose <strong>&quot;Use Existing Customer&quot;</strong> below.
                <br />
                • If this is a valid shared number (e.g. family member or company fleet), click{' '}
                <strong>&quot;Create / Save Anyway (Shared Phone)&quot;</strong>.
              </div>
            </Alert>

            <div className="mb-2 text-[12px] font-bold uppercase text-muted-foreground">
              Matching Customers ({duplicateDialog.duplicates.length})
            </div>

            <div className="flex flex-col gap-2.5">
              {duplicateDialog.duplicates.map((dup) => (
                <div
                  key={dup.id}
                  className="flex items-center justify-between gap-3 rounded-[8px] border border-border bg-card px-3.5 py-3"
                >
                  <div>
                    <div className="text-[14px] font-bold text-foreground">{dup.fullName}</div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Phone size={12} />
                        <strong>{dup.phone}</strong>
                      </span>
                      {dup.alternatePhone && <span>• Alt: {dup.alternatePhone}</span>}
                      {dup.email && (
                        <span className="inline-flex items-center gap-1">
                          • <Mail size={12} /> {dup.email}
                        </span>
                      )}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1">
                        <Car size={12} />
                        <span>{dup.vehicleCount || 0} vehicle(s) registered</span>
                      </span>
                      <span>•</span>
                      <span className="inline-flex items-center gap-1">
                        <ClipboardList size={12} />
                        <span>{dup.jobCount || 0} job(s)</span>
                      </span>
                      {dup.address && (
                        <span className="inline-flex items-center gap-1">
                          • <MapPin size={12} /> {dup.address}
                        </span>
                      )}
                    </div>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setDuplicateDialog(null)
                      setIsAddCustomerOpen(false)
                      setEditingCustomer(null)
                      openCustomerDetail(dup.id)
                    }}
                  >
                    <span>Use Existing Customer</span>
                    <ArrowRight size={13} />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {/* Add / Edit Vehicle Modal */}
      {isVehicleModalOpen && customerDetail && (
        <Modal
          isOpen={true}
          title={editingVehicle ? `Edit Vehicle: ${editingVehicle.registrationNo}` : `Register Vehicle for ${customerDetail.fullName}`}
          onClose={() => {
            setIsVehicleModalOpen(false)
            setEditingVehicle(null)
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsVehicleModalOpen(false)
                  setEditingVehicle(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button onClick={handleSaveVehicle} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : (editingVehicle ? 'Update Vehicle' : 'Register Vehicle')}
              </Button>
            </>
          }
        >
          {formError && (
            <Alert variant="destructive" className="mb-3.5">
              {formError}
            </Alert>
          )}
          <form onSubmit={handleSaveVehicle} className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Registration No.</Label>
                <Input
                  type="text"
                  value={vehicleForm.registrationNo}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, registrationNo: e.target.value.toUpperCase() })}
                  placeholder="e.g. WP CAB-1234"
                  required
                  autoFocus
                />
              </div>
              <div>
                <Label>Vehicle Type</Label>
                <Select
                  value={vehicleForm.vehicleType}
                  onValueChange={(val) => setVehicleForm({ ...vehicleForm, vehicleType: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {VEHICLE_TYPES.map((vt) => (
                      <SelectItem key={vt} value={vt}>{vt}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Make (Brand)</Label>
                <Input
                  type="text"
                  value={vehicleForm.make}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, make: e.target.value })}
                  placeholder="e.g. Toyota, Honda, Suzuki"
                />
              </div>
              <div>
                <Label>Model</Label>
                <Input
                  type="text"
                  value={vehicleForm.model}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, model: e.target.value })}
                  placeholder="e.g. Axio, Vezel, Alto"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Manufacturing Year</Label>
                <Input
                  type="number"
                  value={vehicleForm.year}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, year: e.target.value })}
                  placeholder="e.g. 2018"
                />
              </div>
              <div>
                <Label>Current Mileage (km)</Label>
                <Input
                  type="number"
                  value={vehicleForm.mileage}
                  onChange={(e) => setVehicleForm({ ...vehicleForm, mileage: e.target.value })}
                  placeholder="e.g. 45000"
                />
              </div>
            </div>

            <div>
              <Label>Engine / Chassis No. (Optional)</Label>
              <Input
                type="text"
                value={vehicleForm.engineNo}
                onChange={(e) => setVehicleForm({ ...vehicleForm, engineNo: e.target.value })}
                placeholder="Engine / Chassis number"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
