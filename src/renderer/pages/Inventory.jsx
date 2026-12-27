import React, { useEffect, useState } from 'react'
import { Package, AlertTriangle, Receipt, Plus, CheckCircle2, Pencil, Building2 } from 'lucide-react'
import { toast } from 'sonner'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, KpiCard } from '@/components/ui/card'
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
import { cn } from '@/lib/utils'

const CATEGORIES = [
  'Lubricants & Oils',
  'Filters (Oil, Air, Fuel)',
  'Braking System',
  'Suspension & Steering',
  'Electrical & Batteries',
  'Ignition & Plugs',
  'Fluids & Coolants',
  'Belts & Hoses',
  'General Spares'
]

export const Inventory = ({ prefillReceiveItem = null, onClearPrefill = null }) => {
  const [activeView, setActiveView] = useState('catalog')
  const [items, setItems] = useState([])
  const [allItems, setAllItems] = useState([])
  const [dangerItems, setDangerItems] = useState([])
  const [summary, setSummary] = useState({
    totalItems: 0,
    lowStockCount: 0,
    totalStockValuation: 0,
    totalPotentialSalesValue: 0
  })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('all')
  const [lowStockOnly, setLowStockOnly] = useState(false)

  const [suppliers, setSuppliers] = useState([])
  const [allSuppliers, setAllSuppliers] = useState([])
  const [showInactiveSuppliers] = useState(false)
  const [purchaseBatches, setPurchaseBatches] = useState([])
  const [purchaseFilterSupplierId, setPurchaseFilterSupplierId] = useState('')
  const [purchaseSearch, setPurchaseSearch] = useState('')

  const [isAddItemOpen, setIsAddItemOpen] = useState(false)
  const [isReceiveBatchOpen, setIsReceiveBatchOpen] = useState(false)
  const [selectedItemDetail, setSelectedItemDetail] = useState(null)
  const [editingItem, setEditingItem] = useState(null)

  const [itemForm, setItemForm] = useState({
    sku: '',
    name: '',
    category: CATEGORIES[0],
    defaultSupplierId: '',
    minimumStockLevel: '5',
    currentSellingPrice: '',
    notes: '',
    initialQty: '',
    initialUnitCost: ''
  })

  const [batchForm, setBatchForm] = useState({
    inventoryItemId: '',
    batchNo: '',
    supplierId: '',
    supplierDocumentNo: '',
    receivedAt: new Date().toISOString().slice(0, 10),
    receivedQty: '',
    unitCost: '',
    sellingPrice: '',
    expiryDate: '',
    notes: ''
  })

  const [hasOpeningStock, setHasOpeningStock] = useState(false)
  const [isReplenishSuggested, setIsReplenishSuggested] = useState(false)
  const [isQuickAddItemOpen, setIsQuickAddItemOpen] = useState(false)
  const [quickItemForm, setQuickItemForm] = useState({
    name: '',
    sku: '',
    category: CATEGORIES[0],
    currentSellingPrice: '',
    minimumStockLevel: '5'
  })
  const [isCreatingQuickItem, setIsCreatingQuickItem] = useState(false)

  const [formError, setFormError] = useState('')
  const [toolbarNotice, setToolbarNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const [supplierQuickAddTarget, setSupplierQuickAddTarget] = useState(null)
  const [newSupplierForm, setNewSupplierForm] = useState({ name: '', phone: '', address: '' })
  const [isCreatingSupplier, setIsCreatingSupplier] = useState(false)

  const [isAddSupplierOpen, setIsAddSupplierOpen] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState(null)
  const [supplierTargetContext, setSupplierTargetContext] = useState(null)
  const [supplierForm, setSupplierForm] = useState({
    name: '',
    phone: '',
    address: '',
    notes: ''
  })
  const [supplierFormError, setSupplierFormError] = useState('')
  const [isSupplierSubmitting, setIsSupplierSubmitting] = useState(false)

  const loadInventory = async () => {
    try {
      setLoading(true)
      const filters = {
        search,
        category: selectedCategory !== 'all' ? selectedCategory : null,
        lowStockOnly
      }
      const [itemsList, catalogItems, lowList, sum, activeSupps, fullSupps, batchesList] = await Promise.all([
        window.omega.inventory.list(filters),
        window.omega.inventory.list({}),
        window.omega.inventory.list({ lowStockOnly: true }),
        window.omega.inventory.getSummary(),
        window.omega.inventory.getSuppliers({ includeInactive: false }),
        window.omega.inventory.getSuppliers({ includeInactive: showInactiveSuppliers }),
        window.omega.inventory.getPurchaseBatches({
          supplierId: purchaseFilterSupplierId || null,
          search: purchaseSearch
        })
      ])
      setItems(itemsList)
      setAllItems(catalogItems)
      setDangerItems(lowList)
      setSummary(sum)
      setSuppliers(activeSupps)
      setAllSuppliers(fullSupps)
      setPurchaseBatches(batchesList)
    } catch (err) {
      console.error('Failed to load inventory:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadInventory()
  }, [search, selectedCategory, lowStockOnly, showInactiveSuppliers, purchaseFilterSupplierId, purchaseSearch])

  useEffect(() => {
    if (prefillReceiveItem) {
      openReceiveBatchFor(prefillReceiveItem)
      if (onClearPrefill) {
        onClearPrefill()
      }
    }
  }, [prefillReceiveItem])

  const openItemDetail = async (id) => {
    try {
      const data = await window.omega.inventory.get(id)
      setSelectedItemDetail(data)
    } catch (err) {
      console.error('Failed to load item detail:', err)
    }
  }

  const openReceiveBatchFor = (item, prefillRecommended = false) => {
    setFormError('')
    setToolbarNotice('')
    setSupplierQuickAddTarget(null)
    setIsQuickAddItemOpen(false)
    setIsReplenishSuggested(Boolean(prefillRecommended))
    const recommendedQty = prefillRecommended && item.recommendedReorderQty > 0
      ? String(item.recommendedReorderQty)
      : ''
    const suggestedCost = prefillRecommended && item.weightedUnitCost > 0
      ? String(Math.round(item.weightedUnitCost))
      : ''

    setBatchForm({
      inventoryItemId: String(item.id),
      batchNo: '',
      supplierId: item.defaultSupplierId ? String(item.defaultSupplierId) : (suppliers[0]?.id ? String(suppliers[0].id) : ''),
      supplierDocumentNo: '',
      receivedAt: new Date().toISOString().slice(0, 10),
      receivedQty: recommendedQty,
      unitCost: suggestedCost,
      sellingPrice: item.currentSellingPrice !== undefined && item.currentSellingPrice !== null ? String(item.currentSellingPrice) : '',
      expiryDate: '',
      notes: ''
    })
    setIsReceiveBatchOpen(true)
  }

  const handleQuickCreateItem = async () => {
    setFormError('')
    const trimmedName = quickItemForm.name.trim()
    if (!trimmedName) {
      setFormError('Item name is required.')
      return
    }
    if (quickItemForm.sku && !quickItemForm.sku.trim()) {
      setFormError('SKU cannot be whitespace-only.')
      return
    }
    const trimmedSell = String(quickItemForm.currentSellingPrice ?? '').trim()
    const sellPrice = Number(trimmedSell)
    if (trimmedSell === '' || !Number.isFinite(sellPrice) || sellPrice < 0) {
      setFormError('Selling price is required and must be a non-negative number.')
      return
    }
    const trimmedMin = String(quickItemForm.minimumStockLevel ?? '').trim()
    const minStock = Number(trimmedMin)
    if (trimmedMin !== '' && (!Number.isFinite(minStock) || minStock < 0)) {
      setFormError('Low-stock alert level must be a non-negative number.')
      return
    }

    try {
      setIsCreatingQuickItem(true)
      const created = await window.omega.inventory.createItem({
        name: trimmedName,
        sku: quickItemForm.sku ? quickItemForm.sku.trim() : '',
        category: quickItemForm.category,
        currentSellingPrice: sellPrice,
        minimumStockLevel: trimmedMin !== '' ? minStock : 5,
        initialBatch: null
      })
      const refreshedAll = await window.omega.inventory.list({})
      setAllItems(refreshedAll)
      loadInventory()
      if (created && created.id) {
        setBatchForm((prev) => ({
          ...prev,
          inventoryItemId: String(created.id),
          sellingPrice: String(sellPrice)
        }))
        setIsReplenishSuggested(false)
      }
      setQuickItemForm({
        name: '',
        sku: '',
        category: CATEGORIES[0],
        currentSellingPrice: '',
        minimumStockLevel: '5'
      })
      setIsQuickAddItemOpen(false)
      toast.success('Item created and selected.')
    } catch (err) {
      setFormError(err.message || 'Failed to create item.')
    } finally {
      setIsCreatingQuickItem(false)
    }
  }

  const renderMarginPreview = (sellingRaw, costRaw) => {
    const sellStr = String(sellingRaw ?? '').trim()
    const costStr = String(costRaw ?? '').trim()
    if (sellStr === '' || costStr === '') return null
    const sell = Number(sellStr)
    const cost = Number(costStr)
    if (!Number.isFinite(sell) || !Number.isFinite(cost) || sell < 0 || cost < 0) return null

    if (sell < cost) {
      return (
        <div className="mt-2 flex items-center gap-1.5 rounded-[8px] border border-danger/35 bg-danger-bg px-3 py-1.5 text-[12px] font-semibold text-danger-foreground">
          <AlertTriangle size={14} className="shrink-0" />
          <span>Warning: Selling below buying cost (-Rs. {Math.round(cost - sell).toLocaleString()} per unit)</span>
        </div>
      )
    }

    const profit = sell - cost
    const pct = cost > 0 ? Math.round((profit / cost) * 100) : null
    return (
      <div className="mt-2 flex items-center gap-1.5 rounded-[8px] border border-success/30 bg-success-bg/70 px-3 py-1.5 text-[12px] font-semibold text-success-foreground">
        <CheckCircle2 size={14} className="shrink-0" />
        <span>
          Profit per unit: Rs. {Math.round(profit).toLocaleString()}
          {pct !== null ? ` (+${pct}%)` : ''}
        </span>
      </div>
    )
  }

  const handleQuickCreateSupplier = async (target) => {
    setFormError('')
    const cleanName = newSupplierForm.name.trim()
    if (!cleanName) {
      setFormError('Supplier name is required.')
      return
    }
    try {
      setIsCreatingSupplier(true)
      const created = await window.omega.inventory.createSupplier({
        name: cleanName,
        phone: newSupplierForm.phone.trim(),
        address: newSupplierForm.address.trim()
      })
      const [activeSupps, fullSupps] = await Promise.all([
        window.omega.inventory.getSuppliers({ includeInactive: false }),
        window.omega.inventory.getSuppliers({ includeInactive: showInactiveSuppliers })
      ])
      setSuppliers(activeSupps)
      setAllSuppliers(fullSupps)
      if (created && created.id) {
        if (target === 'item' || target === 'editItem') {
          setItemForm((prev) => ({ ...prev, defaultSupplierId: String(created.id) }))
        } else if (target === 'batch') {
          setBatchForm((prev) => ({ ...prev, supplierId: String(created.id) }))
        }
      }
      setNewSupplierForm({ name: '', phone: '', address: '' })
      setSupplierQuickAddTarget(null)
      toast.success('Supplier added and selected.')
    } catch (err) {
      setFormError(err.message || 'Failed to create supplier.')
    } finally {
      setIsCreatingSupplier(false)
    }
  }

  const renderSupplierField = (target, label, selectedId, onChangeId) => (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <Label className="mb-0">{label}</Label>
        <Button
          size="xs"
          variant="secondary"
          onClick={() => {
            setFormError('')
            setNewSupplierForm({ name: '', phone: '', address: '' })
            setSupplierQuickAddTarget(supplierQuickAddTarget === target ? null : target)
          }}
        >
          <Plus size={11} />
          <span>{supplierQuickAddTarget === target ? 'Close' : 'Add Supplier'}</span>
        </Button>
      </div>
      <Select
        value={selectedId ? String(selectedId) : '__none__'}
        onValueChange={(val) => onChangeId(val === '__none__' ? '' : val)}
      >
        <SelectTrigger>
          <SelectValue placeholder="-- None / Select Supplier --" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="__none__">-- None / Select Supplier --</SelectItem>
          {suppliers.map((s) => (
            <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {supplierQuickAddTarget === target && (
        <div className="mt-2 rounded-[8px] border border-border bg-background p-2.5">
          <div className="mb-1.5 text-[11px] font-bold text-foreground">Quick Add Supplier</div>
          <div className="mb-2 grid grid-cols-2 gap-2">
            <Input
              type="text"
              className="h-8 text-[12px]"
              value={newSupplierForm.name}
              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, name: e.target.value })}
              placeholder="Supplier name *"
            />
            <Input
              type="text"
              className="h-8 text-[12px]"
              value={newSupplierForm.phone}
              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, phone: e.target.value })}
              placeholder="Phone (optional)"
            />
          </div>
          <div className="flex justify-end gap-1.5">
            <Button
              size="xs"
              variant="secondary"
              onClick={() => setSupplierQuickAddTarget(null)}
              disabled={isCreatingSupplier}
            >
              Cancel
            </Button>
            <Button
              size="xs"
              onClick={() => handleQuickCreateSupplier(target)}
              disabled={isCreatingSupplier}
            >
              {isCreatingSupplier ? 'Adding...' : 'Save Supplier'}
            </Button>
          </div>
        </div>
      )}
    </div>
  )

  const handleCreateItem = async (e) => {
    e.preventDefault()
    setFormError('')
    const trimmedName = itemForm.name.trim()
    if (!trimmedName) {
      setFormError('Item name is required.')
      return
    }

    if (itemForm.sku && !itemForm.sku.trim()) {
      setFormError('SKU cannot be whitespace-only.')
      return
    }

    const trimmedMin = String(itemForm.minimumStockLevel ?? '').trim()
    const minStock = Number(trimmedMin)
    if (trimmedMin !== '' && (!Number.isFinite(minStock) || minStock < 0)) {
      setFormError('Minimum stock level must be a non-negative finite number.')
      return
    }

    const trimmedSell = String(itemForm.currentSellingPrice ?? '').trim()
    const sellPrice = Number(trimmedSell)
    if (trimmedSell === '' || !Number.isFinite(sellPrice) || sellPrice < 0) {
      setFormError('Current selling price is required and must be a non-negative number.')
      return
    }

    let initialBatch = null
    if (hasOpeningStock) {
      const trimmedQty = String(itemForm.initialQty ?? '').trim()
      const initQ = Number(trimmedQty)
      if (trimmedQty === '' || !Number.isFinite(initQ) || initQ <= 0) {
        setFormError('Quantity on hand must be a positive number greater than 0.')
        return
      }
      const trimmedCost = String(itemForm.initialUnitCost ?? '').trim()
      const initCost = Number(trimmedCost)
      if (trimmedCost === '' || !Number.isFinite(initCost) || initCost < 0) {
        setFormError('Buying cost per unit is required when entering opening stock.')
        return
      }
      initialBatch = {
        qty: initQ,
        unitCost: initCost,
        supplierId: itemForm.defaultSupplierId ? parseInt(itemForm.defaultSupplierId, 10) : null
      }
    }

    try {
      setIsSubmitting(true)
      await window.omega.inventory.createItem({
        sku: itemForm.sku ? itemForm.sku.trim() : '',
        name: trimmedName,
        category: itemForm.category,
        defaultSupplierId: itemForm.defaultSupplierId ? parseInt(itemForm.defaultSupplierId, 10) : null,
        minimumStockLevel: trimmedMin !== '' ? minStock : 5,
        currentSellingPrice: trimmedSell !== '' ? sellPrice : 0,
        notes: itemForm.notes.trim(),
        initialBatch
      })

      setIsAddItemOpen(false)
      setHasOpeningStock(false)
      setItemForm({
        sku: '',
        name: '',
        category: CATEGORIES[0],
        defaultSupplierId: '',
        minimumStockLevel: '5',
        currentSellingPrice: '',
        notes: '',
        initialQty: '',
        initialUnitCost: ''
      })
      toast.success('Inventory item created.')
      loadInventory()
    } catch (err) {
      setFormError(err.message || 'Failed to create item.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReceiveBatch = async (e) => {
    e.preventDefault()
    setFormError('')
    if (!batchForm.inventoryItemId) {
      setFormError('Valid item is required.')
      return
    }

    const trimmedQty = String(batchForm.receivedQty ?? '').trim()
    const qty = Number(trimmedQty)
    if (trimmedQty === '' || !Number.isFinite(qty) || qty <= 0) {
      setFormError('Received quantity must be a positive number greater than 0.')
      return
    }

    const trimmedCost = String(batchForm.unitCost ?? '').trim()
    const cost = Number(trimmedCost)
    if (trimmedCost === '' || !Number.isFinite(cost) || cost < 0) {
      setFormError('Buying cost per unit is required and must be a non-negative number.')
      return
    }

    const trimmedSell = String(batchForm.sellingPrice ?? '').trim()
    const parsedSell = trimmedSell !== '' ? Number(trimmedSell) : null
    if (trimmedSell !== '' && (!Number.isFinite(parsedSell) || parsedSell < 0)) {
      setFormError('Selling price must be a non-negative number.')
      return
    }

    const itemId = parseInt(batchForm.inventoryItemId, 10)
    const itemPool = allItems.length > 0 ? allItems : items
    const prevItem = itemPool.find((i) => Number(i.id) === itemId)

    try {
      setIsSubmitting(true)
      await window.omega.inventory.receiveBatch({
        inventoryItemId: itemId,
        batchNo: batchForm.batchNo.trim(),
        supplierId: batchForm.supplierId ? parseInt(batchForm.supplierId, 10) : null,
        supplierDocumentNo: batchForm.supplierDocumentNo.trim(),
        receivedAt: batchForm.receivedAt,
        receivedQty: qty,
        unitCost: cost,
        expiryDate: batchForm.expiryDate || null,
        notes: batchForm.notes.trim()
      })

      if (parsedSell !== null && prevItem && parsedSell !== Number(prevItem.currentSellingPrice)) {
        try {
          await window.omega.inventory.updateItem(itemId, { currentSellingPrice: parsedSell })
          toast.success('Stock batch received and selling price updated.')
        } catch (updateErr) {
          toast.warning(`Stock batch received, but selling price could not be updated: ${updateErr.message || 'Unknown error'}`)
        }
      } else {
        toast.success('Stock batch received.')
      }

      setIsReceiveBatchOpen(false)
      loadInventory()
      if (selectedItemDetail && selectedItemDetail.id === itemId) {
        openItemDetail(selectedItemDetail.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to receive stock batch.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleUpdateItem = async (e) => {
    e.preventDefault()
    setFormError('')
    const trimmedName = itemForm.name.trim()
    if (!trimmedName) {
      setFormError('Item name is required.')
      return
    }

    if (itemForm.sku && !itemForm.sku.trim()) {
      setFormError('SKU cannot be whitespace-only.')
      return
    }

    const trimmedMin = String(itemForm.minimumStockLevel ?? '').trim()
    const minStock = Number(trimmedMin)
    if (trimmedMin !== '' && (!Number.isFinite(minStock) || minStock < 0)) {
      setFormError('Minimum stock level must be a non-negative finite number.')
      return
    }

    const trimmedSell = String(itemForm.currentSellingPrice ?? '').trim()
    const sellPrice = Number(trimmedSell)
    if (trimmedSell === '' || !Number.isFinite(sellPrice) || sellPrice < 0) {
      setFormError('Current selling price is required and must be a non-negative number.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.inventory.updateItem(editingItem.id, {
        sku: itemForm.sku ? itemForm.sku.trim() : undefined,
        name: trimmedName,
        category: itemForm.category,
        defaultSupplierId: itemForm.defaultSupplierId ? parseInt(itemForm.defaultSupplierId, 10) : null,
        minimumStockLevel: trimmedMin !== '' ? minStock : undefined,
        currentSellingPrice: trimmedSell !== '' ? sellPrice : undefined,
        notes: itemForm.notes.trim()
      })
      setEditingItem(null)
      toast.success('Item master updated.')
      loadInventory()
      if (selectedItemDetail && selectedItemDetail.id === editingItem.id) {
        openItemDetail(editingItem.id)
      }
    } catch (err) {
      setFormError(err.message || 'Failed to update item.')
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleSaveSupplier = async (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault()
    }
    setSupplierFormError('')
    const trimmedName = supplierForm.name.trim()
    if (!trimmedName) {
      setSupplierFormError('Supplier / Vendor name is required.')
      return
    }

    try {
      setIsSupplierSubmitting(true)
      if (editingSupplier) {
        await window.omega.inventory.updateSupplier(editingSupplier.id, {
          name: trimmedName,
          phone: supplierForm.phone.trim(),
          address: supplierForm.address.trim(),
          notes: supplierForm.notes.trim()
        })
        toast.success('Supplier updated.')
      } else {
        const created = await window.omega.inventory.createSupplier({
          name: trimmedName,
          phone: supplierForm.phone.trim(),
          address: supplierForm.address.trim(),
          notes: supplierForm.notes.trim()
        })

        if (created && created.id) {
          if (supplierTargetContext === 'itemForm' || supplierTargetContext === 'editItem') {
            setItemForm((prev) => ({ ...prev, defaultSupplierId: String(created.id) }))
          } else if (supplierTargetContext === 'batchForm') {
            setBatchForm((prev) => ({ ...prev, supplierId: String(created.id) }))
          }
        }
        toast.success('Supplier saved.')
      }

      setIsAddSupplierOpen(false)
      setEditingSupplier(null)
      setSupplierForm({ name: '', phone: '', address: '', notes: '' })
      setSupplierTargetContext(null)
      loadInventory()
    } catch (err) {
      setSupplierFormError(err.message || 'Failed to save supplier.')
    } finally {
      setIsSupplierSubmitting(false)
    }
  }

  const outOfStockCount = dangerItems.filter((i) => (i.totalStock || 0) <= 0).length
  const estimatedRestockCost = dangerItems.reduce((sum, i) => {
    const unitCostEstimate = i.weightedUnitCost > 0 ? i.weightedUnitCost : (i.currentSellingPrice || 0) * 0.7
    return sum + (i.recommendedReorderQty || 0) * unitCostEstimate
  }, 0)

  return (
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* KPI Cards Row */}
      <div className="mb-6 grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
        <KpiCard
          label="Total Item Masters"
          value={summary.totalItems}
          subtext="Registered catalog parts"
          accent="primary"
        />
        <KpiCard
          label="Low-Stock Danger List"
          value={summary.lowStockCount}
          valueClassName={summary.lowStockCount > 0 ? 'text-danger' : 'text-foreground'}
          subtext={outOfStockCount > 0 ? `${outOfStockCount} out of stock • Click to reorder` : 'Below reorder minimum'}
          accent="danger"
          onClick={() => setActiveView('danger')}
          title="Click to open Stock Danger List"
        />
        <KpiCard
          label="Stock Valuation (Cost)"
          value={`Rs. ${Math.round(summary.totalStockValuation).toLocaleString()}`}
          valueClassName="text-[20px]"
          subtext="Sum of active FIFO batch costs"
          accent="warning"
        />
        <KpiCard
          label="Potential Sales Value"
          value={`Rs. ${Math.round(summary.totalPotentialSalesValue).toLocaleString()}`}
          valueClassName="text-[20px]"
          subtext="Current selling price valuation"
          accent="success"
        />
      </div>

      {/* View Switcher & Actions Toolbar */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <FilterChip active={activeView === 'catalog'} onClick={() => setActiveView('catalog')}>
            <Package size={14} />
            <span>All Stock Items ({summary.totalItems})</span>
          </FilterChip>
          <FilterChip
            active={activeView === 'danger'}
            danger={summary.lowStockCount > 0}
            onClick={() => setActiveView('danger')}
          >
            <AlertTriangle size={14} />
            <span>Stock Danger List ({summary.lowStockCount})</span>
          </FilterChip>
          <FilterChip active={activeView === 'purchases'} onClick={() => setActiveView('purchases')}>
            <Receipt size={14} />
            <span>Purchase Invoices / GRN ({purchaseBatches.length})</span>
          </FilterChip>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditingSupplier(null)
              setSupplierFormError('')
              setSupplierForm({ name: '', phone: '', address: '', notes: '' })
              setSupplierTargetContext(null)
              setToolbarNotice('')
              setIsAddSupplierOpen(true)
            }}
          >
            <Building2 size={14} />
            <span>+ Add Supplier</span>
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() => {
              const target = items[0] || allItems[0]
              if (target) {
                openReceiveBatchFor(target)
              } else {
                setToolbarNotice('Add at least one inventory item first before receiving a stock batch.')
              }
            }}
          >
            <Plus size={14} />
            <span>Receive Stock (GRN)</span>
          </Button>
          <Button
            size="sm"
            onClick={() => {
              setFormError('')
              setToolbarNotice('')
              setSupplierQuickAddTarget(null)
              setHasOpeningStock(false)
              setItemForm({
                sku: '',
                name: '',
                category: CATEGORIES[0],
                defaultSupplierId: '',
                minimumStockLevel: '5',
                currentSellingPrice: '',
                notes: '',
                initialQty: '',
                initialUnitCost: ''
              })
              setIsAddItemOpen(true)
            }}
          >
            <Plus size={14} />
            <span>Add New Item</span>
          </Button>
        </div>
      </div>

      {toolbarNotice && (
        <Alert variant="warning" className="mb-3.5 border-[#FCD34D] bg-[#FEF3C7] text-[#92400E]">
          {toolbarNotice}
        </Alert>
      )}

      {/* VIEW 1: ALL STOCK ITEMS CATALOG */}
      {activeView === 'catalog' && (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2.5">
            <SearchInput
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by part name or SKU..."
            />

            <Select value={selectedCategory} onValueChange={setSelectedCategory}>
              <SelectTrigger className="w-[210px]">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {CATEGORIES.map((cat) => (
                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            <FilterChip active={lowStockOnly} onClick={() => setLowStockOnly(!lowStockOnly)}>
              <AlertTriangle size={14} />
              <span>Low Stock Filter</span>
            </FilterChip>
          </div>

          <Card className="overflow-hidden">
            {loading ? (
              <div className="space-y-3 p-6">
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-full" />
                <Skeleton className="h-8 w-3/4" />
              </div>
            ) : items.length === 0 ? (
              <div className="p-10 text-center text-[13px] text-muted-foreground">
                No inventory items found. Click &quot;+ Add New Item&quot; to register parts.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>SKU &amp; Category</TableHead>
                      <TableHead>Part Name &amp; Supplier</TableHead>
                      <TableHead>In Stock / Min</TableHead>
                      <TableHead>FIFO Cost</TableHead>
                      <TableHead>Selling Price</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const isZeroStock = (item.totalStock || 0) <= 0
                      const avgCost = Math.round(item.weightedUnitCost || 0)
                      const sellPrice = Math.round(item.currentSellingPrice || 0)
                      const isBelowCost = avgCost > 0 && sellPrice < avgCost
                      const marginPct = avgCost > 0 ? Math.round(((sellPrice - avgCost) / avgCost) * 100) : null
                      return (
                        <TableRow
                          key={item.id}
                          className={
                            isZeroStock
                              ? 'bg-[#FFF5F5] hover:bg-[#FEECEC]'
                              : item.isLowStock
                                ? 'bg-[#FFFDF8] hover:bg-[#FEF8EC]'
                                : undefined
                          }
                        >
                          <TableCell className="whitespace-nowrap">
                            <div className="font-mono text-[12px] font-bold text-foreground">{item.sku}</div>
                            <span className="mt-1 inline-block whitespace-nowrap rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                              {item.category}
                            </span>
                          </TableCell>
                          <TableCell>
                            <div className="font-bold leading-[1.3] text-foreground">{item.name}</div>
                            {item.defaultSupplierName && (
                              <div className="mt-0.5 text-[11px] text-muted-foreground">
                                Supplier: {item.defaultSupplierName}
                              </div>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div>
                              <span className={cn('text-[14px] font-extrabold', item.isLowStock ? 'text-danger' : 'text-foreground')}>
                                {item.totalStock}
                              </span>
                              <span className="ml-1 text-[11px] text-muted-foreground">
                                ({item.activeBatchesCount} {item.activeBatchesCount === 1 ? 'batch' : 'batches'})
                              </span>
                            </div>
                            <div className="text-[11px] text-muted-foreground">
                              Min level: {item.minimumStockLevel} units
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-semibold text-muted-foreground">
                            {avgCost > 0 ? `Rs. ${avgCost.toLocaleString()}` : '—'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <div className={cn('font-bold', isBelowCost ? 'text-danger-foreground' : 'text-foreground')}>
                              Rs. {sellPrice.toLocaleString()}
                            </div>
                            {isBelowCost ? (
                              <div className="mt-0.5 inline-flex items-center gap-1 rounded border border-danger/35 bg-danger-bg px-1.5 py-0.5 text-[10px] font-bold text-danger-foreground">
                                <AlertTriangle size={11} />
                                <span>Loss: -Rs. {(avgCost - sellPrice).toLocaleString()}</span>
                              </div>
                            ) : marginPct !== null ? (
                              <div className="text-[11px] font-semibold text-success-foreground">
                                +{marginPct}% margin
                              </div>
                            ) : null}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              status={isZeroStock ? 'out_of_stock' : item.isLowStock ? 'low_stock' : 'in_stock'}
                              text={isZeroStock ? 'Out of Stock' : item.isLowStock ? 'Low Stock' : 'In Stock'}
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right">
                            <div className="inline-flex flex-nowrap gap-1.5">
                              <Button size="sm" variant="secondary" onClick={() => openItemDetail(item.id)}>
                                Batches ({item.activeBatchesCount})
                              </Button>
                              <Button size="sm" onClick={() => openReceiveBatchFor(item)}>
                                + Receive
                              </Button>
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
        </>
      )}

      {/* VIEW 2: STOCK DANGER LIST */}
      {activeView === 'danger' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3.5 rounded-[14px] border border-danger/35 bg-[#FFF5F5] px-5 py-4 sm:grid-cols-3">
            <div>
              <div className="text-[11px] font-bold uppercase text-danger-foreground">
                Critical Danger Items (At / Below Reorder Level)
              </div>
              <div className="mt-1 text-[24px] font-extrabold text-danger">
                {dangerItems.length} {dangerItems.length === 1 ? 'Part' : 'Parts'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase text-danger-foreground">
                Completely Depleted (0 Stock)
              </div>
              <div className={cn('mt-1 text-[24px] font-extrabold', outOfStockCount > 0 ? 'text-danger' : 'text-foreground')}>
                {outOfStockCount} {outOfStockCount === 1 ? 'Part' : 'Parts'}
              </div>
            </div>
            <div>
              <div className="text-[11px] font-bold uppercase text-danger-foreground">
                Est. Replenishment Budget
              </div>
              <div className="mt-1 text-[22px] font-extrabold text-foreground">
                Rs. {Math.round(estimatedRestockCost).toLocaleString()}
              </div>
            </div>
          </div>

          <Card className="overflow-hidden">
            <CardHeader>
              <div>
                <CardTitle className="inline-flex items-center gap-1.5 text-danger-foreground">
                  <AlertTriangle size={16} />
                  <span>Stock Danger &amp; Reorder Action List</span>
                </CardTitle>
                <div className="mt-0.5 text-[12px] text-muted-foreground">
                  Items where current stock is equal to or below the minimum reorder threshold
                </div>
              </div>
            </CardHeader>

            {dangerItems.length === 0 ? (
              <div className="flex items-center justify-center gap-1.5 p-10 text-center text-[13px] font-semibold text-success-foreground">
                <CheckCircle2 size={16} />
                <span>All inventory items are currently above their minimum reorder levels!</span>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Part Name, SKU &amp; Category</TableHead>
                      <TableHead>Stock vs Min</TableHead>
                      <TableHead>Shortfall</TableHead>
                      <TableHead>Suggested Order</TableHead>
                      <TableHead>Preferred Supplier</TableHead>
                      <TableHead>Urgency</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {dangerItems.map((item) => {
                      const isZero = (item.totalStock || 0) <= 0
                      return (
                        <TableRow
                          key={item.id}
                          className={isZero ? 'bg-[#FFF0F0] hover:bg-[#FEE4E4]' : 'bg-[#FFFDF8] hover:bg-[#FEF8EC]'}
                        >
                          <TableCell>
                            <div className="font-bold leading-[1.3]">{item.name}</div>
                            <div className="mt-0.5 text-[11px] text-muted-foreground">
                              <span className="font-mono font-bold text-foreground">{item.sku}</span>
                              {' • '}
                              <span>{item.category}</span>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="text-[15px] font-extrabold text-danger">{item.totalStock}</span>
                            <span className="text-[12px] font-semibold text-muted-foreground">
                              {' '}/ {item.minimumStockLevel} min
                            </span>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-bold text-danger-foreground">
                            {item.shortfallQty > 0 ? `-${item.shortfallQty} units` : 'At limit'}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <span className="inline-block whitespace-nowrap rounded-[6px] bg-accent px-2 py-0.5 font-extrabold text-primary">
                              +{item.recommendedReorderQty} units
                            </span>
                          </TableCell>
                          <TableCell>
                            {item.defaultSupplierName ? (
                              <div>
                                <div className="font-semibold">{item.defaultSupplierName}</div>
                                <div className="text-[11px] text-muted-foreground">
                                  {item.defaultSupplierPhone || 'No phone on file'}
                                </div>
                              </div>
                            ) : (
                              <span className="text-[12px] text-muted-foreground">Unassigned</span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">
                            <Badge
                              status={isZero ? 'out_of_stock' : 'low_stock'}
                              text={isZero ? 'Out of Stock' : 'Low Stock'}
                            />
                          </TableCell>
                          <TableCell className="whitespace-nowrap text-right">
                            <Button size="sm" onClick={() => openReceiveBatchFor(item, true)}>
                              <Plus size={13} />
                              <span>Replenish (+{item.recommendedReorderQty})</span>
                            </Button>
                          </TableCell>
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* VIEW 3: SUPPLIER PURCHASE INVOICES / GRN LOG */}
      {activeView === 'purchases' && (
        <Card className="overflow-hidden">
          <CardHeader className="flex-wrap">
            <div>
              <CardTitle className="inline-flex items-center gap-1.5">
                <Receipt size={16} />
                <span>Supplier Purchase Invoices &amp; GRN Batch Log</span>
              </CardTitle>
              <div className="mt-0.5 text-[12px] text-muted-foreground">
                History of stock batches received from suppliers with GRN / Supplier Invoice references
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Input
                type="text"
                className="h-8.5 w-[220px] text-[12px]"
                placeholder="Search GRN #, Batch #, or Part..."
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
              />
              <Select
                value={purchaseFilterSupplierId ? String(purchaseFilterSupplierId) : '__all__'}
                onValueChange={(val) => setPurchaseFilterSupplierId(val === '__all__' ? '' : val)}
              >
                <SelectTrigger size="sm" className="h-8.5 w-[190px]">
                  <SelectValue placeholder="All Suppliers" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__all__">All Suppliers</SelectItem>
                  {allSuppliers.map((s) => (
                    <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </CardHeader>

          {purchaseBatches.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-muted-foreground">
              No supplier purchase batches match the selected filters.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Received Date</TableHead>
                    <TableHead>GRN / Batch No</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Part &amp; SKU</TableHead>
                    <TableHead>Received / Left</TableHead>
                    <TableHead>Unit Cost</TableHead>
                    <TableHead className="text-right">Total Cost</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {purchaseBatches.map((b) => (
                    <TableRow key={b.id}>
                      <TableCell className="whitespace-nowrap text-[12px] text-muted-foreground">{b.receivedAt}</TableCell>
                      <TableCell className="whitespace-nowrap">
                        <div className="font-mono text-[12px] font-bold text-primary">
                          {b.supplierDocumentNo || '—'}
                        </div>
                        <div className="font-mono text-[11px] text-muted-foreground">{b.batchNo}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap font-semibold">{b.supplierName}</TableCell>
                      <TableCell>
                        <div className="font-semibold">{b.itemName}</div>
                        <div className="font-mono text-[11px] text-muted-foreground">{b.itemSku}</div>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">
                        <span className="font-bold">{b.receivedQty}</span>
                        <span className="text-[11px] text-muted-foreground"> rcvd • </span>
                        <span className={cn('font-bold', b.remainingQty > 0 ? 'text-success-foreground' : 'text-muted-foreground')}>
                          {b.remainingQty} left
                        </span>
                      </TableCell>
                      <TableCell className="whitespace-nowrap">Rs. {Number(b.unitCost || 0).toLocaleString()}</TableCell>
                      <TableCell className="whitespace-nowrap text-right font-extrabold">
                        Rs. {Math.round(b.totalCost || 0).toLocaleString()}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </Card>
      )}

      {/* Item Detail / Batch Breakdown Modal */}
      {selectedItemDetail && (
        <Modal
          isOpen={true}
          title={`Inventory Batches for: ${selectedItemDetail.name}`}
          size="lg"
          onClose={() => setSelectedItemDetail(null)}
          footer={
            <div className="flex w-full justify-between">
              <Button
                variant="secondary"
                onClick={() => {
                  setFormError('')
                  setToolbarNotice('')
                  setSupplierQuickAddTarget(null)
                  setEditingItem(selectedItemDetail)
                  setItemForm({
                    sku: selectedItemDetail.sku || '',
                    name: selectedItemDetail.name,
                    category: selectedItemDetail.category || CATEGORIES[0],
                    defaultSupplierId: selectedItemDetail.defaultSupplierId ? String(selectedItemDetail.defaultSupplierId) : '',
                    minimumStockLevel: String(selectedItemDetail.minimumStockLevel),
                    currentSellingPrice: String(selectedItemDetail.currentSellingPrice),
                    notes: selectedItemDetail.notes || ''
                  })
                }}
              >
                <Pencil size={13} />
                <span>Edit Item Master</span>
              </Button>
              <Button onClick={() => openReceiveBatchFor(selectedItemDetail)}>
                <Plus size={14} />
                <span>Receive New Batch for this Item</span>
              </Button>
            </div>
          }
        >
          <div className="space-y-5">
            <div className="grid grid-cols-2 gap-3.5 rounded-[10px] bg-background p-3.5 sm:grid-cols-4">
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">TOTAL STOCK</div>
                <div className={cn('text-[16px] font-extrabold', selectedItemDetail.isLowStock ? 'text-danger' : 'text-foreground')}>
                  {selectedItemDetail.totalStock} units
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">SELLING PRICE</div>
                <div className="text-[14px] font-bold">Rs. {selectedItemDetail.currentSellingPrice?.toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">STOCK VALUATION</div>
                <div className="text-[14px] font-bold">Rs. {Math.round(selectedItemDetail.totalCostValuation).toLocaleString()}</div>
              </div>
              <div>
                <div className="text-[11px] font-semibold text-muted-foreground">REORDER THRESHOLD</div>
                <div className="text-[14px] font-bold">{selectedItemDetail.minimumStockLevel} units</div>
              </div>
            </div>

            <div>
              <h4 className="m-0 mb-2.5 text-[14px] font-bold">
                Batch Tracking (FIFO Cost Allocation)
              </h4>

              {selectedItemDetail.batches?.length === 0 ? (
                <p className="m-0 text-[13px] text-muted-foreground">
                  No stock batches received yet. Click &quot;+ Receive New Batch&quot; to add stock.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-[10px] border border-border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Batch No</TableHead>
                        <TableHead>Received Date</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>GRN / Doc No</TableHead>
                        <TableHead>Unit Cost</TableHead>
                        <TableHead>Received Qty</TableHead>
                        <TableHead>Remaining Qty</TableHead>
                        <TableHead>Batch Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedItemDetail.batches.map((b) => (
                        <TableRow key={b.id}>
                          <TableCell className="font-bold">{b.batchNo}</TableCell>
                          <TableCell>{b.receivedAt}</TableCell>
                          <TableCell>{b.supplierName || '—'}</TableCell>
                          <TableCell>{b.supplierDocumentNo || '—'}</TableCell>
                          <TableCell className="font-semibold">Rs. {b.unitCost.toLocaleString()}</TableCell>
                          <TableCell>{b.receivedQty}</TableCell>
                          <TableCell className={cn('font-extrabold', b.remainingQty > 0 ? 'text-primary' : 'text-muted-foreground')}>
                            {b.remainingQty}
                          </TableCell>
                          <TableCell>
                            <Badge
                              status={b.remainingQty > 0 ? 'available' : 'off_duty'}
                              text={b.remainingQty > 0 ? 'Active Stock' : 'Depleted'}
                            />
                          </TableCell>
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

      {/* Add New Item Modal */}
      {isAddItemOpen && (
        <Modal
          isOpen={true}
          title="Add New Inventory Item"
          size="lg"
          onClose={() => setIsAddItemOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsAddItemOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleCreateItem} disabled={isSubmitting}>
                {isSubmitting ? 'Saving...' : 'Save Item'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleCreateItem} className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[2fr_1fr]">
              <div>
                <Label required>Item Name</Label>
                <Input
                  type="text"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  placeholder="e.g. Brake Pad Set, Synthetic Engine Oil 4L"
                  required
                  autoFocus
                />
              </div>
              <div>
                <Label>SKU / Item Code</Label>
                <Input
                  type="text"
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                  placeholder="e.g. INV-1042"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <Label>Category</Label>
                <Select
                  value={itemForm.category}
                  onValueChange={(val) => setItemForm({ ...itemForm, category: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {itemForm.category && !CATEGORIES.includes(itemForm.category) && (
                      <SelectItem value={itemForm.category}>{itemForm.category}</SelectItem>
                    )}
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {renderSupplierField(
                'item',
                'Default Supplier',
                itemForm.defaultSupplierId,
                (val) => setItemForm({ ...itemForm, defaultSupplierId: val })
              )}
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Selling Price (What Customer Pays) (Rs.)</Label>
                <Input
                  type="number"
                  step="any"
                  value={itemForm.currentSellingPrice}
                  onChange={(e) => setItemForm({ ...itemForm, currentSellingPrice: e.target.value })}
                  placeholder="e.g. 5500"
                  required
                />
              </div>
              <div>
                <Label>Low-Stock Alert At (Qty)</Label>
                <Input
                  type="number"
                  value={itemForm.minimumStockLevel}
                  onChange={(e) => setItemForm({ ...itemForm, minimumStockLevel: e.target.value })}
                  placeholder="e.g. 5"
                />
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Warn me when stock drops to this number or below (use 0 for no alert).
                </div>
              </div>
            </div>

            <div>
              <Label>Notes (Optional)</Label>
              <Input
                type="text"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                placeholder="Compatible models, shelf location, etc."
              />
            </div>

            <div className="rounded-[10px] border border-border bg-background p-3.5">
              <label className="flex cursor-pointer items-center gap-2 text-[13px] font-bold text-foreground">
                <Checkbox
                  checked={hasOpeningStock}
                  onCheckedChange={(checked) => setHasOpeningStock(Boolean(checked))}
                />
                <span>I already have stock on hand</span>
              </label>

              {!hasOpeningStock ? (
                <div className="mt-1.5 pl-6 text-[12px] text-muted-foreground">
                  Item will be saved with 0 stock. You can add stock later via Receive Stock (GRN).
                </div>
              ) : (
                <div className="mt-3">
                  <div className="grid grid-cols-2 gap-3.5">
                    <div>
                      <Label required>Quantity On Hand Right Now</Label>
                      <Input
                        type="number"
                        step="any"
                        value={itemForm.initialQty}
                        onChange={(e) => setItemForm({ ...itemForm, initialQty: e.target.value })}
                        placeholder="e.g. 10"
                      />
                    </div>
                    <div>
                      <Label required>Buying Cost per Unit (Rs.)</Label>
                      <Input
                        type="number"
                        step="any"
                        value={itemForm.initialUnitCost}
                        onChange={(e) => setItemForm({ ...itemForm, initialUnitCost: e.target.value })}
                        placeholder="e.g. 3000"
                      />
                    </div>
                  </div>
                  <div className="mt-1.5 text-[11px] text-muted-foreground">
                    Used to calculate your profit margin when this part is used on a job.
                  </div>
                  {renderMarginPreview(itemForm.currentSellingPrice, itemForm.initialUnitCost)}
                </div>
              )}
            </div>
          </form>
        </Modal>
      )}

      {/* Receive Stock / Add Batch Modal */}
      {isReceiveBatchOpen && (
        <Modal
          isOpen={true}
          title="Receive Supplier Stock Batch (GRN / Purchase Invoice)"
          onClose={() => setIsReceiveBatchOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsReceiveBatchOpen(false)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleReceiveBatch} disabled={isSubmitting}>
                {isSubmitting ? 'Receiving...' : 'Add Stock Batch'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <form onSubmit={handleReceiveBatch} className="space-y-4">
            {(() => {
              const itemPool = allItems.length > 0 ? allItems : items
              const selectedBatchItem = itemPool.find((i) => String(i.id) === String(batchForm.inventoryItemId))
              const currentQty = Number(selectedBatchItem?.totalStock || 0)
              const addQty = Number(String(batchForm.receivedQty ?? '').trim())
              const hasValidAddQty = String(batchForm.receivedQty ?? '').trim() !== '' && Number.isFinite(addQty) && addQty > 0

              return (
                <>
                  <div>
                    <div className="mb-1.5 flex items-center justify-between">
                      <Label required className="mb-0">Item / Part</Label>
                      <Button
                        size="xs"
                        variant="secondary"
                        onClick={() => {
                          setFormError('')
                          setQuickItemForm({
                            name: '',
                            sku: '',
                            category: CATEGORIES[0],
                            currentSellingPrice: '',
                            minimumStockLevel: '5'
                          })
                          setIsQuickAddItemOpen((prev) => !prev)
                        }}
                      >
                        <Plus size={11} />
                        <span>{isQuickAddItemOpen ? 'Close' : 'New Item'}</span>
                      </Button>
                    </div>
                    <Select
                      value={batchForm.inventoryItemId ? String(batchForm.inventoryItemId) : undefined}
                      onValueChange={(val) => {
                        const nextItem = itemPool.find((i) => String(i.id) === val)
                        setIsReplenishSuggested(false)
                        setBatchForm((prev) => ({
                          ...prev,
                          inventoryItemId: val,
                          sellingPrice:
                            nextItem && nextItem.currentSellingPrice !== undefined && nextItem.currentSellingPrice !== null
                              ? String(nextItem.currentSellingPrice)
                              : ''
                        }))
                      }}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select item..." />
                      </SelectTrigger>
                      <SelectContent>
                        {itemPool.map((i) => (
                          <SelectItem key={i.id} value={String(i.id)}>
                            {i.name} ({i.sku}) • Current Stock: {i.totalStock}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>

                    {isQuickAddItemOpen && (
                      <div className="mt-2 rounded-[8px] border border-border bg-background p-3">
                        <div className="mb-2 text-[12px] font-bold text-foreground">Quick Add New Item</div>
                        <div className="space-y-2.5">
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[2fr_1fr]">
                            <Input
                              type="text"
                              className="h-8 text-[12px]"
                              value={quickItemForm.name}
                              onChange={(e) => setQuickItemForm({ ...quickItemForm, name: e.target.value })}
                              placeholder="Item Name *"
                            />
                            <Input
                              type="text"
                              className="h-8 text-[12px]"
                              value={quickItemForm.sku}
                              onChange={(e) => setQuickItemForm({ ...quickItemForm, sku: e.target.value })}
                              placeholder="SKU / Code (optional)"
                            />
                          </div>
                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                            <Select
                              value={quickItemForm.category}
                              onValueChange={(val) => setQuickItemForm({ ...quickItemForm, category: val })}
                            >
                              <SelectTrigger size="sm" className="h-8 text-[12px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {CATEGORIES.map((cat) => (
                                  <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <Input
                              type="number"
                              step="any"
                              className="h-8 text-[12px]"
                              value={quickItemForm.currentSellingPrice}
                              onChange={(e) => setQuickItemForm({ ...quickItemForm, currentSellingPrice: e.target.value })}
                              placeholder="Selling Price (Rs.) *"
                            />
                            <Input
                              type="number"
                              className="h-8 text-[12px]"
                              value={quickItemForm.minimumStockLevel}
                              onChange={(e) => setQuickItemForm({ ...quickItemForm, minimumStockLevel: e.target.value })}
                              placeholder="Low-Stock Alert At"
                            />
                          </div>
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => setIsQuickAddItemOpen(false)}
                              disabled={isCreatingQuickItem}
                            >
                              Cancel
                            </Button>
                            <Button
                              size="xs"
                              onClick={handleQuickCreateItem}
                              disabled={isCreatingQuickItem}
                            >
                              {isCreatingQuickItem ? 'Saving...' : 'Save Item'}
                            </Button>
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedBatchItem && (
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-muted/50 px-3 py-2 text-[12px]">
                        <div>
                          <span className="text-muted-foreground">Currently in Stock: </span>
                          <strong className="text-foreground">{currentQty} units</strong>
                        </div>
                        {hasValidAddQty && (
                          <div>
                            <span className="text-muted-foreground">After Receiving: </span>
                            <strong className="text-primary">
                              {currentQty} + {addQty} = {currentQty + addQty} units
                            </strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <div className="grid grid-cols-2 gap-3.5">
                      <div>
                        <Label required>Quantity Bought / Received</Label>
                        <Input
                          type="number"
                          step="any"
                          value={batchForm.receivedQty}
                          onChange={(e) => {
                            setIsReplenishSuggested(false)
                            setBatchForm({ ...batchForm, receivedQty: e.target.value })
                          }}
                          placeholder="e.g. 20"
                          required
                          autoFocus
                        />
                        {isReplenishSuggested && (
                          <div className="mt-1 text-[11px] text-muted-foreground">
                            Suggested quantity (edit if needed).
                          </div>
                        )}
                      </div>
                      <div>
                        <Label required>Buying Cost per Unit (Rs.)</Label>
                        <Input
                          type="number"
                          step="any"
                          value={batchForm.unitCost}
                          onChange={(e) => setBatchForm({ ...batchForm, unitCost: e.target.value })}
                          placeholder="e.g. 3000"
                          required
                        />
                      </div>
                    </div>

                    <div className="mt-3.5">
                      <Label>Selling Price (Rs.)</Label>
                      <Input
                        type="number"
                        step="any"
                        value={batchForm.sellingPrice}
                        onChange={(e) => setBatchForm({ ...batchForm, sellingPrice: e.target.value })}
                        placeholder="e.g. 5500"
                      />
                      <div className="mt-1 text-[11px] text-muted-foreground">
                        Updates selling price for future job cards (leave unchanged to keep current price).
                      </div>
                    </div>

                    {renderMarginPreview(batchForm.sellingPrice, batchForm.unitCost)}
                  </div>
                </>
              )
            })()}

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <Label required>Received Date</Label>
                <Input
                  type="date"
                  value={batchForm.receivedAt}
                  onChange={(e) => setBatchForm({ ...batchForm, receivedAt: e.target.value })}
                  required
                />
              </div>
              {renderSupplierField(
                'batch',
                'Supplier',
                batchForm.supplierId,
                (val) => setBatchForm({ ...batchForm, supplierId: val })
              )}
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Batch No. (Optional)</Label>
                <Input
                  type="text"
                  value={batchForm.batchNo}
                  onChange={(e) => setBatchForm({ ...batchForm, batchNo: e.target.value })}
                  placeholder="Auto-generated if empty"
                />
              </div>
              <div>
                <Label>Supplier Invoice / GRN Document No.</Label>
                <Input
                  type="text"
                  value={batchForm.supplierDocumentNo}
                  onChange={(e) => setBatchForm({ ...batchForm, supplierDocumentNo: e.target.value })}
                  placeholder="e.g. GRN-2026-89 / INV-4401"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label>Expiry Date (Optional)</Label>
                <Input
                  type="date"
                  value={batchForm.expiryDate}
                  onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                />
              </div>
              <div>
                <Label>Batch Notes (Optional)</Label>
                <Input
                  type="text"
                  value={batchForm.notes}
                  onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
                  placeholder="Optional purchase notes"
                />
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Edit Item Master Modal */}
      {editingItem && (
        <Modal
          isOpen={true}
          title={`Edit Item Master: ${editingItem.name}`}
          onClose={() => setEditingItem(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setEditingItem(null)} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleUpdateItem} disabled={isSubmitting}>
                {isSubmitting ? 'Updating...' : 'Update Item Master'}
              </Button>
            </>
          }
        >
          {formError && <Alert variant="destructive" className="mb-3.5">{formError}</Alert>}
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-[8px] border border-border bg-muted/50 px-3.5 py-2.5 text-[12px]">
            <div>
              <span className="text-muted-foreground">Currently in Stock: </span>
              <strong className="text-foreground">{editingItem.totalStock} units</strong>
              <span className="ml-2 italic text-muted-foreground">(Read-only; cannot be edited here)</span>
            </div>
            <Button
              size="xs"
              variant="secondary"
              onClick={() => {
                const target = editingItem
                setEditingItem(null)
                openReceiveBatchFor(target)
              }}
            >
              <Plus size={12} />
              <span>Receive Stock</span>
            </Button>
          </div>
          <form onSubmit={handleUpdateItem} className="space-y-4">
            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[2fr_1fr]">
              <div>
                <Label required>Item Name</Label>
                <Input
                  type="text"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label>SKU / Code</Label>
                <Input
                  type="text"
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
              <div>
                <Label>Category</Label>
                <Select
                  value={itemForm.category}
                  onValueChange={(val) => setItemForm({ ...itemForm, category: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {itemForm.category && !CATEGORIES.includes(itemForm.category) && (
                      <SelectItem value={itemForm.category}>{itemForm.category}</SelectItem>
                    )}
                    {CATEGORIES.map((cat) => (
                      <SelectItem key={cat} value={cat}>{cat}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {renderSupplierField(
                'editItem',
                'Default Supplier',
                itemForm.defaultSupplierId,
                (val) => setItemForm({ ...itemForm, defaultSupplierId: val })
              )}
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Selling Price (What Customer Pays) (Rs.)</Label>
                <Input
                  type="number"
                  step="any"
                  value={itemForm.currentSellingPrice}
                  onChange={(e) => setItemForm({ ...itemForm, currentSellingPrice: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label>Low-Stock Alert At (Qty)</Label>
                <Input
                  type="number"
                  value={itemForm.minimumStockLevel}
                  onChange={(e) => setItemForm({ ...itemForm, minimumStockLevel: e.target.value })}
                />
                <div className="mt-1 text-[11px] text-muted-foreground">
                  Warn me when stock drops to this number or below (use 0 for no alert).
                </div>
              </div>
            </div>

            <div>
              <Label>Notes (Optional)</Label>
              <Input
                type="text"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                placeholder="Compatible models, shelf location, etc."
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Add / Edit Supplier Modal */}
      {isAddSupplierOpen && (
        <Modal
          isOpen={true}
          title={editingSupplier ? `Edit Supplier: ${editingSupplier.name}` : 'Add New Parts Supplier'}
          onClose={() => {
            setIsAddSupplierOpen(false)
            setEditingSupplier(null)
          }}
          footer={
            <>
              <Button
                variant="secondary"
                onClick={() => {
                  setIsAddSupplierOpen(false)
                  setEditingSupplier(null)
                }}
                disabled={isSupplierSubmitting}
              >
                Cancel
              </Button>
              <Button onClick={handleSaveSupplier} disabled={isSupplierSubmitting}>
                {isSupplierSubmitting ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Save Supplier'}
              </Button>
            </>
          }
        >
          {supplierFormError && <Alert variant="destructive" className="mb-3.5">{supplierFormError}</Alert>}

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
              <Label>Notes (Optional)</Label>
              <Textarea
                rows={2}
                value={supplierForm.notes}
                onChange={(e) => setSupplierForm({ ...supplierForm, notes: e.target.value })}
                placeholder="e.g. Supplies genuine Toyota & Nissan filters with 30-day credit term"
              />
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
