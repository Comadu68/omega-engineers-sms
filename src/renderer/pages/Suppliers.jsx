import React, { useEffect, useState } from 'react'
import { Eye, Plus, Building2, MapPin, Receipt, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, KpiCard } from '@/components/ui/card'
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

const SL_PHONE_REGEX = /^0[1-9]\d{8}$/

export const Suppliers = () => {
  const [suppliers, setSuppliers] = useState([])
  const [purchaseBatches, setPurchaseBatches] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [showInactive, setShowInactive] = useState(false)

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState(null)
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    phone: '',
    address: '',
    notes: ''
  })
  const [formError, setFormError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [selectedSupplierHistory, setSelectedSupplierHistory] = useState(null)

  const loadSuppliersData = async () => {
    try {
      setLoading(true)
      const [suppList, batchesList] = await Promise.all([
        window.omega.inventory.getSuppliers({ includeInactive: true }),
        window.omega.inventory.getPurchaseBatches({})
      ])
      setSuppliers(suppList || [])
      setPurchaseBatches(batchesList || [])
    } catch (err) {
      console.error('Failed to load suppliers:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadSuppliersData()
  }, [])

  const openCreateModal = () => {
    setEditingSupplier(null)
    setFormError('')
    setSupplierForm({ name: '', phone: '', address: '', notes: '' })
    setIsModalOpen(true)
  }

  const openEditModal = (supplier) => {
    setEditingSupplier(supplier)
    setFormError('')
    setSupplierForm({
      name: supplier.name || '',
      phone: supplier.phone || '',
      address: supplier.address || '',
      notes: supplier.notes || ''
    })
    setIsModalOpen(true)
  }

  const handleSaveSupplier = async (e) => {
    if (e) e.preventDefault()
    setFormError('')

    const trimmedName = supplierForm.name.trim()
    if (!trimmedName) {
      setFormError('Supplier name is required.')
      return
    }

    const rawPhone = (supplierForm.phone || '').trim()
    if (rawPhone) {
      const normalizedPhone = rawPhone.replace(/[\s-]/g, '')
      if (!SL_PHONE_REGEX.test(normalizedPhone)) {
        setFormError('Invalid Sri Lankan phone number. Must be 10 digits starting with 0 (e.g. 0771234567 or 0112345678).')
        return
      }
    }

    try {
      setIsSubmitting(true)
      const payload = {
        name: trimmedName,
        phone: rawPhone,
        address: (supplierForm.address || '').trim(),
        notes: (supplierForm.notes || '').trim()
      }

      if (editingSupplier) {
        await window.omega.inventory.updateSupplier(editingSupplier.id, payload)
        toast.success('Supplier updated.')
      } else {
        await window.omega.inventory.createSupplier(payload)
        toast.success('Supplier registered.')
      }

      setIsModalOpen(false)
      setEditingSupplier(null)
      await loadSuppliersData()
    } catch (err) {
      setFormError(err.message || 'Failed to save supplier.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleToggleActive = async (supplier) => {
    try {
      const nextActive = supplier.is_active ? 0 : 1
      await window.omega.inventory.deactivateSupplier(supplier.id, nextActive)
      toast.success(nextActive ? 'Supplier reactivated.' : 'Supplier deactivated.')
      await loadSuppliersData()
    } catch (err) {
      toast.error(err.message || 'Failed to update supplier status.')
    }
  }

  const filteredSuppliers = suppliers.filter((s) => {
    if (!showInactive && !s.is_active) return false
    if (!search.trim()) return true
    const q = search.trim().toLowerCase()
    return (
      (s.name || '').toLowerCase().includes(q) ||
      (s.phone || '').toLowerCase().includes(q) ||
      (s.address || '').toLowerCase().includes(q) ||
      (s.notes || '').toLowerCase().includes(q)
    )
  })

  const activeCount = suppliers.filter((s) => s.is_active).length
  const inactiveCount = suppliers.length - activeCount
  const totalBatchesCount = suppliers.reduce((sum, s) => sum + (s.batchesCount || 0), 0)
  const totalPurchaseValue = suppliers.reduce((sum, s) => sum + (s.totalPurchasesValue || 0), 0)

  const supplierHistoryBatches = selectedSupplierHistory
    ? purchaseBatches.filter((b) => Number(b.supplierId) === Number(selectedSupplierHistory.id))
    : []

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* KPI Summary Cards */}
      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <KpiCard
          label="Active Suppliers"
          value={activeCount}
          subtext={inactiveCount > 0 ? `${inactiveCount} inactive vendor(s)` : 'All registered vendors active'}
          accent="primary"
        />
        <KpiCard
          label="Total Registered Vendors"
          value={suppliers.length}
          subtext="Spare parts & lubricant suppliers"
          accent="info"
        />
        <KpiCard
          label="GRN Batches Received"
          value={totalBatchesCount}
          subtext="Total supplier purchase deliveries"
          accent="warning"
        />
        <KpiCard
          label="Total Purchases Volume"
          value={`Rs. ${Math.round(totalPurchaseValue).toLocaleString()}`}
          valueClassName="text-[20px]"
          subtext="Cumulative supplier GRN value"
          accent="success"
        />
      </div>

      {/* Toolbar */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <SearchInput
            containerClassName="max-w-[360px]"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search supplier by name, phone, address, or items..."
          />
          <FilterChip active={showInactive} onClick={() => setShowInactive(!showInactive)}>
            <Eye size={14} />
            <span>Show Inactive Suppliers ({inactiveCount})</span>
          </FilterChip>
        </div>

        <Button onClick={openCreateModal}>
          <Plus size={15} />
          <span>Register New Supplier</span>
        </Button>
      </div>

      {/* Suppliers Directory Table */}
      <Card className="overflow-hidden">
        <CardHeader>
          <div>
            <CardTitle className="inline-flex items-center gap-1.5">
              <Building2 size={16} />
              <span>Registered Spare Parts Suppliers</span>
            </CardTitle>
            <div className="mt-0.5 text-[12px] text-muted-foreground">
              Maintain supplier contact records, credit/supply notes, and review purchase volume
            </div>
          </div>
        </CardHeader>

        {loading ? (
          <div className="space-y-3 p-6">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-2/3" />
          </div>
        ) : filteredSuppliers.length === 0 ? (
          <div className="p-10 text-center text-[13px] text-muted-foreground">
            No suppliers match your search. Click &quot;+ Register New Supplier&quot; to add a vendor.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Supplier &amp; Address</TableHead>
                  <TableHead>Contact Phone</TableHead>
                  <TableHead>Supply Notes</TableHead>
                  <TableHead>Purchases &amp; GRNs</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredSuppliers.map((s) => (
                  <TableRow key={s.id} className={!s.is_active ? 'opacity-60' : undefined}>
                    <TableCell>
                      <div className="font-bold text-foreground">{s.name}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-muted-foreground">
                        {s.address ? (
                          <>
                            <MapPin size={11} />
                            <span>{s.address}</span>
                          </>
                        ) : (
                          'No address specified'
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-[12px] font-semibold">
                      {s.phone || '—'}
                    </TableCell>
                    <TableCell className="max-w-[240px] text-[12px] text-muted-foreground">
                      {s.notes || '—'}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="font-bold text-foreground">
                        Rs. {Math.round(s.totalPurchasesValue || 0).toLocaleString()}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {s.batchesCount || 0} {s.batchesCount === 1 ? 'GRN batch' : 'GRN batches'}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <Badge
                        status={s.is_active ? 'available' : 'off_duty'}
                        text={s.is_active ? 'Active' : 'Inactive'}
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap text-right">
                      <div className="inline-flex flex-nowrap gap-1.5">
                        <Button size="sm" variant="secondary" onClick={() => setSelectedSupplierHistory(s)}>
                          <Receipt size={13} />
                          <span>GRNs ({s.batchesCount || 0})</span>
                        </Button>
                        <Button size="sm" variant="secondary" onClick={() => openEditModal(s)}>
                          <Pencil size={13} />
                          <span>Edit</span>
                        </Button>
                        <Button
                          size="sm"
                          variant={s.is_active ? 'destructive' : 'success'}
                          onClick={() => handleToggleActive(s)}
                        >
                          {s.is_active ? 'Deactivate' : 'Reactivate'}
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </Card>

      {/* Add / Edit Supplier Modal */}
      {isModalOpen && (
        <Modal
          isOpen={true}
          title={editingSupplier ? `Edit Supplier: ${editingSupplier.name}` : 'Register New Parts Supplier'}
          onClose={() => {
            setIsModalOpen(false)
            setEditingSupplier(null)
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsModalOpen(false)
                  setEditingSupplier(null)
                }}
                disabled={isSubmitting}
              >
                Cancel
              </Button>
              <Button onClick={handleSaveSupplier} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Save Supplier'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}

          <form onSubmit={handleSaveSupplier} className="space-y-4">
            <div>
              <Label required>Supplier / Vendor Name</Label>
              <Input
                type="text"
                value={supplierForm.name}
                onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                placeholder="e.g. Dimo Lanka Auto Parts, United Motors"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Contact Phone (Sri Lanka 10-digit)</Label>
                <Input
                  type="text"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                  placeholder="e.g. 011 234 5678 or 077 123 4567"
                />
              </div>
              <div>
                <Label>Address / Location</Label>
                <Input
                  type="text"
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  placeholder="e.g. Panchikawatta, Colombo 10"
                />
              </div>
            </div>

            <div>
              <Label>Supply Notes (Optional)</Label>
              <Textarea
                rows={2}
                value={supplierForm.notes}
                onChange={(e) => setSupplierForm({ ...supplierForm, notes: e.target.value })}
                placeholder="e.g. Genuine Toyota & Nissan filters, 30-day credit term"
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Supplier GRN History Modal */}
      {selectedSupplierHistory && (
        <Modal
          isOpen={true}
          title={`Purchase Invoices & GRN History — ${selectedSupplierHistory.name}`}
          size="lg"
          onClose={() => setSelectedSupplierHistory(null)}
          footer={
            <Button variant="secondary" onClick={() => setSelectedSupplierHistory(null)}>
              Close
            </Button>
          }
        >
          <div className="mb-4 grid grid-cols-3 gap-3 rounded-[10px] bg-background px-4 py-3">
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground">CONTACT PHONE</div>
              <div className="mt-0.5 text-[14px] font-bold">{selectedSupplierHistory.phone || '—'}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground">TOTAL GRN BATCHES</div>
              <div className="mt-0.5 text-[15px] font-extrabold">{selectedSupplierHistory.batchesCount || 0}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-muted-foreground">TOTAL PURCHASE VALUE</div>
              <div className="mt-0.5 text-[15px] font-extrabold text-primary">
                Rs. {Math.round(selectedSupplierHistory.totalPurchasesValue || 0).toLocaleString()}
              </div>
            </div>
          </div>

          {supplierHistoryBatches.length === 0 ? (
            <div className="p-7 text-center text-[13px] text-muted-foreground">
              No purchase invoices / GRN batches recorded for this supplier yet.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-[10px] border border-border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>GRN / Invoice No</TableHead>
                    <TableHead>Batch No</TableHead>
                    <TableHead>Part (SKU)</TableHead>
                    <TableHead>Qty Received</TableHead>
                    <TableHead>Remaining</TableHead>
                    <TableHead>Unit Cost</TableHead>
                    <TableHead>Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {supplierHistoryBatches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-[12px] text-muted-foreground">{b.receivedAt}</TableCell>
                      <TableCell className="whitespace-nowrap font-mono font-bold text-primary">
                        {b.supplierDocumentNo || '—'}
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-mono text-[12px]">{b.batchNo}</TableCell>
                      <TableCell>
                        <div className="font-semibold">{b.itemName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{b.itemSku}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-bold">{b.receivedQty}</TableCell>
                      <TableCell
                        className={cn(
                          'whitespace-nowrap font-bold',
                          b.remainingQty > 0 ? 'text-success-foreground' : 'text-muted-foreground'
                        )}
                      >
                        {b.remainingQty}
                      </TableCell>
                      <TableCell className="whitespace-nowrap">Rs. {Number(b.unitCost || 0).toLocaleString()}</TableCell>
                      <TableCell className="whitespace-nowrap font-extrabold">
                        Rs. {Math.round(b.totalCost || 0).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Modal>
      )}
    </div>
  )
}
