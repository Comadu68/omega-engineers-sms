import React, { useEffect, useState } from 'react'
import { Plus, Phone, Zap, ArrowRight, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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

export const Mechanics = ({ onNavigateToJob }) => {
  const [mechanics, setMechanics] = useState([])
  const [loading, setLoading] = useState(true)
  const [selectedMechanic, setSelectedMechanic] = useState(null)

  const [isAddModalOpen, setIsAddModalOpen] = useState(false)
  const [editingMechanic, setEditingMechanic] = useState(null)
  const [form, setForm] = useState({
    name: '',
    phone: '',
    specialty: 'Engine & Transmission',
    availabilityStatus: 'available'
  })
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const loadMechanics = async () => {
    try {
      setLoading(true)
      const list = await window.omega.mechanics.list()
      setMechanics(list)
    } catch (err) {
      console.error('Failed to load mechanics:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadMechanics()
  }, [])

  const openMechanicDetail = async (id) => {
    try {
      const data = await window.omega.mechanics.get(id)
      setSelectedMechanic(data)
    } catch (err) {
      console.error('Failed to load mechanic detail:', err)
    }
  }

  const handleCreateMechanic = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!form.name.trim()) {
      setFormError('Mechanic name is required.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.mechanics.create(form)
      setIsAddModalOpen(false)
      setForm({ name: '', phone: '', specialty: 'Engine & Transmission', availabilityStatus: 'available' })
      toast.success('Mechanic registered.')
      loadMechanics()
    } catch (err) {
      setFormError(err.message || 'Failed to create mechanic.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateMechanic = async (e) => {
    e.preventDefault()
    setFormError('')
    try {
      setIsSubmitting(true)
      await window.omega.mechanics.update(editingMechanic.id, form)
      setEditingMechanic(null)
      toast.success('Mechanic updated.')
      loadMechanics()
      if (selectedMechanic && selectedMechanic.id === editingMechanic.id) {
        openMechanicDetail(editingMechanic.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to update mechanic.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleQuickStatusChange = async (id, newStatus) => {
    try {
      await window.omega.mechanics.updateStatus(id, newStatus)
      toast.success(`Availability updated to ${newStatus.replace(/_/g, ' ')}.`)
      loadMechanics()
      if (selectedMechanic && selectedMechanic.id === id) {
        openMechanicDetail(id)
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update status.')
    }
  }

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3.5">
        <div>
          <h2 className="m-0 text-[18px] font-extrabold text-foreground">Mechanic Workshop Roster</h2>
          <div className="text-[12px] text-muted-foreground">
            Track technician availability, current active assignments, and workload capacity.
          </div>
        </div>
        <Button
          onClick={() => {
            setFormError('')
            setForm({ name: '', phone: '', specialty: 'Engine & Transmission', availabilityStatus: 'available' })
            setIsAddModalOpen(true)
          }}
        >
          <Plus size={15} />
          <span>Register New Mechanic</span>
        </Button>
      </div>

      {loading ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          <Skeleton className="h-44 rounded-[14px]" />
          <Skeleton className="h-44 rounded-[14px]" />
          <Skeleton className="h-44 rounded-[14px]" />
        </div>
      ) : mechanics.length === 0 ? (
        <Card className="p-10 text-center">
          <p className="m-0 text-[13px] text-muted-foreground">
            No mechanics registered yet. Click &quot;+ Register New Mechanic&quot; to add workshop staff.
          </p>
        </Card>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-4">
          {mechanics.map((m) => {
            const isBusy = m.activeWorkload >= 2
            const topBorderClass =
              m.availabilityStatus === 'available'
                ? 'border-t-success'
                : m.availabilityStatus === 'busy'
                  ? 'border-t-warning'
                  : 'border-t-[#9CA3AF]'
            return (
              <Card
                key={m.id}
                className={cn('flex flex-col justify-between border-t-4', topBorderClass)}
              >
                <CardContent className="flex h-full flex-col justify-between p-5">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="m-0 mb-0.5 text-[16px] font-extrabold text-foreground">
                          {m.name}
                        </h3>
                        <div className="text-[12px] font-semibold text-primary">
                          {m.specialty}
                        </div>
                      </div>
                      <Badge status={m.availabilityStatus} />
                    </div>

                    <div className="my-3.5 flex flex-col gap-1 text-[12px] text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Phone size={12} />
                        <span>Phone: <strong className="text-foreground">{m.phone || '—'}</strong></span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Zap size={12} />
                        <span>
                          Current Workload:{' '}
                          <strong className={isBusy ? 'text-warning' : 'text-foreground'}>
                            {m.activeWorkload} {m.activeWorkload === 1 ? 'active job' : 'active jobs'}
                          </strong>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border-subtle pt-3">
                    <Select
                      value={m.availabilityStatus}
                      onValueChange={(val) => handleQuickStatusChange(m.id, val)}
                    >
                      <SelectTrigger size="sm" className="h-7.5 w-[116px] text-[11px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="available">Available</SelectItem>
                        <SelectItem value="busy">Busy</SelectItem>
                        <SelectItem value="off_duty">Off Duty</SelectItem>
                      </SelectContent>
                    </Select>

                    <div className="flex items-center gap-1.5">
                      <Button size="sm" variant="secondary" onClick={() => openMechanicDetail(m.id)}>
                        <span>View Assigned Jobs</span>
                        <ArrowRight size={13} />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="secondary"
                        title="Edit Mechanic"
                        onClick={() => {
                          setFormError('')
                          setEditingMechanic(m)
                          setForm({
                            name: m.name,
                            phone: m.phone || '',
                            specialty: m.specialty || '',
                            availabilityStatus: m.availabilityStatus
                          })
                        }}
                      >
                        <Pencil size={13} />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Mechanic Detail Modal */}
      {selectedMechanic && (
        <Modal
          isOpen={true}
          title={`Technician Profile: ${selectedMechanic.name}`}
          size="lg"
          onClose={() => setSelectedMechanic(null)}
          footer={
            <Button variant="secondary" onClick={() => setSelectedMechanic(null)}>
              Close
            </Button>
          }
        >
          <div className="space-y-5">
            <div className="grid grid-cols-3 gap-3.5 rounded-[10px] bg-background p-3.5">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">SPECIALTY</div>
                <div className="text-[13px] font-bold">{selectedMechanic.specialty}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">PHONE</div>
                <div className="text-[13px] font-bold">{selectedMechanic.phone || '—'}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">STATUS</div>
                <div className="mt-0.5"><Badge status={selectedMechanic.availabilityStatus} /></div>
              </div>
            </div>

            <div>
              <h4 className="m-0 mb-3 text-[14px] font-bold">
                Active Assigned Job Cards ({selectedMechanic.assignedJobs?.length || 0})
              </h4>

              {selectedMechanic.assignedJobs?.length === 0 ? (
                <p className="m-0 rounded-[8px] border border-dashed border-border bg-[#FAFBFD] p-4 text-[13px] text-muted-foreground">
                  No active jobs currently assigned to this mechanic.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Job ID</TableHead>
                        <TableHead>Vehicle</TableHead>
                        <TableHead>Customer</TableHead>
                        <TableHead>Complaint / Issue</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedMechanic.assignedJobs.map((j) => (
                        <TableRow
                          key={j.id}
                          className={onNavigateToJob ? 'cursor-pointer' : undefined}
                          onClick={() => {
                            if (onNavigateToJob) {
                              setSelectedMechanic(null)
                              onNavigateToJob(j.id)
                            }
                          }}
                        >
                          <TableCell className={cn('font-bold', onNavigateToJob && 'text-primary')}>
                            {j.jobNo}
                          </TableCell>
                          <TableCell className="font-semibold">{j.registrationNo} ({j.vehicleModel})</TableCell>
                          <TableCell>{j.customerName}</TableCell>
                          <TableCell>{j.complaint}</TableCell>
                          <TableCell><Badge status={j.status} /></TableCell>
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

      {/* Add / Edit Mechanic Modal */}
      {(isAddModalOpen || editingMechanic) && (
        <Modal
          isOpen={true}
          title={editingMechanic ? 'Edit Mechanic Information' : 'Register New Mechanic'}
          onClose={() => {
            setIsAddModalOpen(false)
            setEditingMechanic(null)
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsAddModalOpen(false)
                  setEditingMechanic(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button
                onClick={editingMechanic ? handleUpdateMechanic : handleCreateMechanic}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : (editingMechanic ? 'Update Mechanic' : 'Register Mechanic')}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={editingMechanic ? handleUpdateMechanic : handleCreateMechanic} className="space-y-4">
            <div>
              <Label required>Mechanic Name</Label>
              <Input
                type="text"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="e.g. S. Kumara, R. Bandara"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Contact Phone</Label>
                <Input
                  type="text"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="e.g. 071 234 5678"
                />
              </div>
              <div>
                <Label>Specialty / Skill Area</Label>
                <Input
                  type="text"
                  value={form.specialty}
                  onChange={(e) => setForm({ ...form, specialty: e.target.value })}
                  placeholder="e.g. Engine Overhaul, Brake Specialist, Auto Electrical"
                />
              </div>
            </div>

            <div>
              <Label>Current Availability Status</Label>
              <Select
                value={form.availabilityStatus}
                onValueChange={(val) => setForm({ ...form, availabilityStatus: val })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="available">Available</SelectItem>
                  <SelectItem value="busy">Busy</SelectItem>
                  <SelectItem value="off_duty">Off Duty</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
