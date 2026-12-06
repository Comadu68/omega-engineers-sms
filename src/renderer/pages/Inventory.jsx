import React, { useEffect, useState } from 'react'
import { Package, AlertTriangle, Receipt, Plus, Search, CheckCircle2, Pencil, Building2 } from 'lucide-react'
import { Modal } from '../components/Modal'
import { Badge } from '../components/Badge'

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
  const [activeView, setActiveView] = useState('catalog') // 'catalog' | 'danger' | 'purchases'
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

  // Suppliers & Purchase Batches (SCRUM-25 & SCRUM-29)
  const [suppliers, setSuppliers] = useState([])
  const [allSuppliers, setAllSuppliers] = useState([])
  const [showInactiveSuppliers, setShowInactiveSuppliers] = useState(false)
  const [purchaseBatches, setPurchaseBatches] = useState([])
  const [purchaseFilterSupplierId, setPurchaseFilterSupplierId] = useState('')
  const [purchaseSearch, setPurchaseSearch] = useState('')

  // Modals
  const [isAddItemOpen, setIsAddItemOpen] = useState(false)
  const [isReceiveBatchOpen, setIsReceiveBatchOpen] = useState(false)
  const [selectedItemDetail, setSelectedItemDetail] = useState(null)
  const [editingItem, setEditingItem] = useState(null)

  // Forms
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
    expiryDate: '',
    notes: ''
  })

  const [formError, setFormError] = useState('')
  const [toolbarNotice, setToolbarNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Inline quick-add supplier state inside Add Item, Edit Item, and Receive Batch modals
  // (avoids nested modal backdrops when creating a supplier mid-form)
  const [supplierQuickAddTarget, setSupplierQuickAddTarget] = useState(null) // 'item' | 'editItem' | 'batch' | null
  const [newSupplierForm, setNewSupplierForm] = useState({ name: '', phone: '', address: '' })
  const [isCreatingSupplier, setIsCreatingSupplier] = useState(false)

  // Supplier Add / Edit Modal State (SCRUM-24 & SCRUM-29)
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
      // Maintain both active-only suppliers (for item/batch dropdowns) and allSuppliers
      // (for Purchase Invoices / GRN filtering, respecting showInactiveSuppliers).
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

  // Clear parent App.jsx's inventoryPrefillReceive state via onClearPrefill once consumed
  // so revisiting the Inventory tab does not re-open the Receive Stock modal unexpectedly.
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
    const recommendedQty = prefillRecommended && item.recommendedReorderQty > 0
      ? String(item.recommendedReorderQty)
      : ''
    const suggestedCost = prefillRecommended && item.weightedUnitCost > 0
      ? String(Math.round(item.weightedUnitCost))
      : ''

    setBatchForm({
      inventoryItemId: item.id,
      batchNo: '',
      supplierId: item.defaultSupplierId || (suppliers[0]?.id || ''),
      supplierDocumentNo: '',
      receivedAt: new Date().toISOString().slice(0, 10),
      receivedQty: recommendedQty,
      unitCost: suggestedCost,
      expiryDate: '',
      notes: ''
    })
    setIsReceiveBatchOpen(true)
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
      // Refresh both active-only `suppliers` (for item/batch dropdowns) and `allSuppliers`
      // (for Purchase Invoices / GRN filter) so the new supplier appears everywhere immediately.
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
    } catch (err) {
      setFormError(err.message || 'Failed to create supplier.')
    } finally {
      setIsCreatingSupplier(false)
    }
  }

  const renderSupplierField = (target, label, selectedId, onChangeId) => (
    <div className="form-group">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
        <label className="form-label" style={{ margin: 0 }}>{label}</label>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          style={{ padding: '2px 8px', fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
          onClick={() => {
            setFormError('')
            setNewSupplierForm({ name: '', phone: '', address: '' })
            setSupplierQuickAddTarget(supplierQuickAddTarget === target ? null : target)
          }}
        >
          <Plus size={11} />
          <span>{supplierQuickAddTarget === target ? 'Close' : 'Add Supplier'}</span>
        </button>
      </div>
      <select
        className="form-select"
        value={selectedId}
        onChange={(e) => onChangeId(e.target.value)}
      >
        <option value="">-- None / Select Supplier --</option>
        {suppliers.map((s) => (
          <option key={s.id} value={s.id}>{s.name}</option>
        ))}
      </select>
      {supplierQuickAddTarget === target && (
        <div style={{ marginTop: '8px', padding: '10px', background: 'var(--bg-main)', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
          <div style={{ fontSize: '11px', fontWeight: 700, marginBottom: '6px', color: 'var(--text-main)' }}>
            Quick Add Supplier
          </div>
          <div className="form-row" style={{ marginBottom: '6px' }}>
            <input
              type="text"
              className="form-input"
              style={{ fontSize: '12px', padding: '6px 8px' }}
              value={newSupplierForm.name}
              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, name: e.target.value })}
              placeholder="Supplier name *"
            />
            <input
              type="text"
              className="form-input"
              style={{ fontSize: '12px', padding: '6px 8px' }}
              value={newSupplierForm.phone}
              onChange={(e) => setNewSupplierForm({ ...newSupplierForm, phone: e.target.value })}
              placeholder="Phone (optional)"
            />
          </div>
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSupplierQuickAddTarget(null)}
              disabled={isCreatingSupplier}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => handleQuickCreateSupplier(target)}
              disabled={isCreatingSupplier}
            >
              {isCreatingSupplier ? 'Adding...' : 'Save Supplier'}
            </button>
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
    const trimmedQty = String(itemForm.initialQty ?? '').trim()
    if (trimmedQty !== '') {
      const initQ = Number(trimmedQty)
      if (!Number.isFinite(initQ) || initQ <= 0) {
        setFormError('Initial batch quantity must be greater than 0.')
        return
      }
      const trimmedCost = String(itemForm.initialUnitCost ?? '').trim()
      const initCost = Number(trimmedCost)
      if (trimmedCost === '' || !Number.isFinite(initCost) || initCost < 0) {
        setFormError('Initial unit cost is required when adding an initial stock batch.')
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
      setFormError('Unit cost price is required and must be a non-negative number.')
      return
    }

    try {
      setIsSubmitting(true)
      await window.omega.inventory.receiveBatch({
        inventoryItemId: parseInt(batchForm.inventoryItemId, 10),
        batchNo: batchForm.batchNo.trim(),
        supplierId: batchForm.supplierId ? parseInt(batchForm.supplierId, 10) : null,
        supplierDocumentNo: batchForm.supplierDocumentNo.trim(),
        receivedAt: batchForm.receivedAt,
        receivedQty: qty,
        unitCost: cost,
        expiryDate: batchForm.expiryDate || null,
        notes: batchForm.notes.trim()
      })

      setIsReceiveBatchOpen(false)
      loadInventory()
      if (selectedItemDetail && selectedItemDetail.id === parseInt(batchForm.inventoryItemId, 10)) {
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
      }

      setIsAddSupplierOpen(false)
      setEditingSupplier(null)
      setSupplierForm({ name: '', phone: '', address: '', notes: '' })
      setSupplierTargetContext(null)
      // Refresh full inventory data so both active-only `suppliers` and `allSuppliers` stay in sync.
      loadInventory()
    } catch (err) {
      setSupplierFormError(err.message || 'Failed to save supplier.')
    } finally {
      setIsSupplierSubmitting(false)
    }
  }

  // Stock Danger List computed summary (SCRUM-28)
  const outOfStockCount = dangerItems.filter((i) => (i.totalStock || 0) <= 0).length
  const estimatedRestockCost = dangerItems.reduce((sum, i) => {
    const unitCostEstimate = i.weightedUnitCost > 0 ? i.weightedUnitCost : (i.currentSellingPrice || 0) * 0.7
    return sum + (i.recommendedReorderQty || 0) * unitCostEstimate
  }, 0)

  return (
    <div className="content-scrollable">
      {/* KPI Cards Row */}
      <div className="kpi-grid">
        <div className="kpi-card" style={{ '--accent-color': 'var(--primary)' }}>
          <div className="kpi-label">Total Item Masters</div>
          <div className="kpi-value">{summary.totalItems}</div>
          <div className="kpi-subtext">Registered catalog parts</div>
        </div>

        <div
          className="kpi-card"
          style={{ '--accent-color': 'var(--danger)', cursor: 'pointer' }}
          onClick={() => setActiveView('danger')}
          title="Click to open Stock Danger List"
        >
          <div className="kpi-label">Low-Stock Danger List</div>
          <div className="kpi-value" style={{ color: summary.lowStockCount > 0 ? 'var(--danger)' : 'var(--text-main)' }}>
            {summary.lowStockCount}
          </div>
          <div className="kpi-subtext">
            {outOfStockCount > 0 ? `${outOfStockCount} out of stock • Click to reorder` : 'Below reorder minimum'}
          </div>
        </div>

        <div className="kpi-card" style={{ '--accent-color': 'var(--warning)' }}>
          <div className="kpi-label">Stock Valuation (Cost)</div>
          <div className="kpi-value" style={{ fontSize: '20px' }}>
            Rs. {Math.round(summary.totalStockValuation).toLocaleString()}
          </div>
          <div className="kpi-subtext">Sum of active FIFO batch costs</div>
        </div>

        <div className="kpi-card" style={{ '--accent-color': 'var(--success)' }}>
          <div className="kpi-label">Potential Sales Value</div>
          <div className="kpi-value" style={{ fontSize: '20px' }}>
            Rs. {Math.round(summary.totalPotentialSalesValue).toLocaleString()}
          </div>
          <div className="kpi-subtext">Current selling price valuation</div>
        </div>
      </div>

      {/* View Switcher Tabs (SCRUM-24, SCRUM-25, SCRUM-28) */}
      <div className="toolbar" style={{ marginBottom: '14px', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'nowrap', gap: '10px' }}>
        <div className="filter-chips" style={{ flexWrap: 'nowrap' }}>
          <button
            type="button"
            className={`chip ${activeView === 'catalog' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveView('catalog')}
          >
            <Package size={14} />
            <span>All Stock Items ({summary.totalItems})</span>
          </button>
          <button
            type="button"
            className={`chip ${summary.lowStockCount > 0 ? 'chip-danger' : ''} ${activeView === 'danger' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveView('danger')}
          >
            <AlertTriangle size={14} />
            <span>Stock Danger List ({summary.lowStockCount})</span>
          </button>
          <button
            type="button"
            className={`chip ${activeView === 'purchases' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => setActiveView('purchases')}
          >
            <Receipt size={14} />
            <span>Purchase Invoices / GRN ({purchaseBatches.length})</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'nowrap', flexShrink: 0 }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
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
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => {
              // Fall back to unfiltered `allItems` if active catalog filters yield no rows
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
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            onClick={() => {
              setFormError('')
              setToolbarNotice('')
              setSupplierQuickAddTarget(null)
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
          </button>
        </div>
      </div>

      {toolbarNotice && (
        <div style={{ background: '#FEF3C7', color: '#92400E', padding: '10px 14px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px', border: '1px solid #FCD34D' }}>
          {toolbarNotice}
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 1: ALL STOCK ITEMS CATALOG (SCRUM-24)                          */}
      {/* =================================================================== */}
      {activeView === 'catalog' && (
        <>
          <div className="toolbar">
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flex: 1, flexWrap: 'wrap' }}>
              <div className="search-input-wrap">
                <span className="search-icon"><Search size={14} /></span>
                <input
                  type="text"
                  className="search-input"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by part name or SKU..."
                />
              </div>

              <select
                className="form-select"
                style={{ width: 'auto', minWidth: '170px' }}
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
              >
                <option value="all">All Categories</option>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>

              <button
                type="button"
                className={`chip ${lowStockOnly ? 'active' : ''}`}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                onClick={() => setLowStockOnly(!lowStockOnly)}
              >
                <AlertTriangle size={14} />
                <span>Low Stock Filter</span>
              </button>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            {loading ? (
              <div style={{ padding: '36px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading inventory stock...
              </div>
            ) : items.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No inventory items found. Click &quot;+ Add New Item&quot; to register parts.
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>SKU &amp; Category</th>
                    <th>Part Name &amp; Supplier</th>
                    <th>In Stock / Min</th>
                    <th>FIFO Cost</th>
                    <th>Selling Price</th>
                    <th>Status</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => {
                    const isZeroStock = (item.totalStock || 0) <= 0
                    const avgCost = Math.round(item.weightedUnitCost || 0)
                    const sellPrice = Math.round(item.currentSellingPrice || 0)
                    const isBelowCost = avgCost > 0 && sellPrice < avgCost
                    const marginPct = avgCost > 0 ? Math.round(((sellPrice - avgCost) / avgCost) * 100) : null
                    return (
                      <tr key={item.id} style={{ background: isZeroStock ? '#FFF5F5' : item.isLowStock ? '#FFFDF8' : 'transparent' }}>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 700, color: 'var(--text-main)', fontFamily: 'monospace', fontSize: '12px' }}>
                            {item.sku}
                          </div>
                          <span
                            style={{
                              display: 'inline-block',
                              whiteSpace: 'nowrap',
                              marginTop: '3px',
                              fontSize: '10px',
                              fontWeight: 600,
                              color: 'var(--text-muted)',
                              background: 'var(--bg-main)',
                              padding: '2px 7px',
                              borderRadius: '4px',
                              border: '1px solid var(--border-color)'
                            }}
                          >
                            {item.category}
                          </span>
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: 'var(--text-main)', lineHeight: 1.3 }}>{item.name}</div>
                          {item.defaultSupplierName && (
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '2px' }}>
                              Supplier: {item.defaultSupplierName}
                            </div>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div>
                            <span style={{ fontWeight: 800, fontSize: '14px', color: item.isLowStock ? 'var(--danger)' : 'var(--text-main)' }}>
                              {item.totalStock}
                            </span>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginLeft: '4px' }}>
                              ({item.activeBatchesCount} {item.activeBatchesCount === 1 ? 'batch' : 'batches'})
                            </span>
                          </div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '1px' }}>
                            Min level: {item.minimumStockLevel} units
                          </div>
                        </td>
                        <td style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', fontWeight: 600 }}>
                          {avgCost > 0 ? `Rs. ${avgCost.toLocaleString()}` : '—'}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 700, color: isBelowCost ? 'var(--danger-text)' : 'var(--text-main)' }}>
                            Rs. {sellPrice.toLocaleString()}
                          </div>
                          {isBelowCost ? (
                            <div
                              style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                marginTop: '2px',
                                fontSize: '10px',
                                fontWeight: 700,
                                color: 'var(--danger-text)',
                                background: 'var(--danger-bg)',
                                padding: '1px 6px',
                                borderRadius: '4px',
                                border: '1px solid rgba(227, 87, 87, 0.35)'
                              }}
                            >
                              <AlertTriangle size={11} />
                              <span>Loss: -Rs. {(avgCost - sellPrice).toLocaleString()}</span>
                            </div>
                          ) : marginPct !== null ? (
                            <div style={{ fontSize: '11px', color: 'var(--success-text)', fontWeight: 600 }}>
                              +{marginPct}% margin
                            </div>
                          ) : null}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <Badge
                            status={isZeroStock ? 'out_of_stock' : item.isLowStock ? 'low_stock' : 'in_stock'}
                            text={isZeroStock ? 'Out of Stock' : item.isLowStock ? 'Low Stock' : 'In Stock'}
                          />
                        </td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          <div style={{ display: 'inline-flex', gap: '6px', flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => openItemDetail(item.id)}
                            >
                              Batches ({item.activeBatchesCount})
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => openReceiveBatchFor(item)}
                            >
                              + Receive
                            </button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}

      {/* =================================================================== */}
      {/* VIEW 2: STOCK DANGER LIST / LOW-STOCK REPLENISHMENT (SCRUM-28)      */}
      {/* =================================================================== */}
      {activeView === 'danger' && (
        <div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '14px',
              marginBottom: '16px',
              padding: '16px 20px',
              background: '#FFF5F5',
              border: '1px solid rgba(227, 87, 87, 0.35)',
              borderRadius: 'var(--radius-lg)'
            }}
          >
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--danger-text)', textTransform: 'uppercase' }}>
                Critical Danger Items (At / Below Reorder Level)
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: 'var(--danger)', marginTop: '4px' }}>
                {dangerItems.length} {dangerItems.length === 1 ? 'Part' : 'Parts'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--danger-text)', textTransform: 'uppercase' }}>
                Completely Depleted (0 Stock)
              </div>
              <div style={{ fontSize: '24px', fontWeight: 800, color: outOfStockCount > 0 ? 'var(--danger)' : 'var(--text-main)', marginTop: '4px' }}>
                {outOfStockCount} {outOfStockCount === 1 ? 'Part' : 'Parts'}
              </div>
            </div>
            <div>
              <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--danger-text)', textTransform: 'uppercase' }}>
                Est. Replenishment Budget
              </div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--text-main)', marginTop: '4px' }}>
                Rs. {Math.round(estimatedRestockCost).toLocaleString()}
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 0, overflowX: 'auto' }}>
            <div className="card-header" style={{ padding: '16px 20px', margin: 0 }}>
              <div>
                <h3 className="card-title" style={{ color: 'var(--danger-text)', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  <AlertTriangle size={16} />
                  <span>Stock Danger &amp; Reorder Action List</span>
                </h3>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  Items where current stock is equal to or below the minimum reorder threshold
                </div>
              </div>
            </div>

            {dangerItems.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--success-text)', fontWeight: 600, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                <CheckCircle2 size={16} />
                <span>All inventory items are currently above their minimum reorder levels!</span>
              </div>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Part Name, SKU &amp; Category</th>
                    <th>Stock vs Min</th>
                    <th>Shortfall</th>
                    <th>Suggested Order</th>
                    <th>Preferred Supplier</th>
                    <th>Urgency</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dangerItems.map((item) => {
                    const isZero = (item.totalStock || 0) <= 0
                    return (
                      <tr key={item.id} style={{ background: isZero ? '#FFF0F0' : '#FFFDF8' }}>
                        <td>
                          <div style={{ fontWeight: 700, lineHeight: 1.3 }}>{item.name}</div>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '3px' }}>
                            <span style={{ fontFamily: 'monospace', fontWeight: 700, color: 'var(--text-main)' }}>{item.sku}</span>
                            {' • '}
                            <span>{item.category}</span>
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 800, fontSize: '15px', color: 'var(--danger)' }}>
                            {item.totalStock}
                          </span>
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
                            {' '}/ {item.minimumStockLevel} min
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 700, color: 'var(--danger-text)' }}>
                            {item.shortfallQty > 0 ? `-${item.shortfallQty} units` : 'At limit'}
                          </span>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-block', whiteSpace: 'nowrap', fontWeight: 800, color: 'var(--primary)', background: 'var(--primary-light)', padding: '3px 8px', borderRadius: '6px' }}>
                            +{item.recommendedReorderQty} units
                          </span>
                        </td>
                        <td>
                          {item.defaultSupplierName ? (
                            <div>
                              <div style={{ fontWeight: 600 }}>{item.defaultSupplierName}</div>
                              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                {item.defaultSupplierPhone || 'No phone on file'}
                              </div>
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Unassigned</span>
                          )}
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <Badge
                            status={isZero ? 'out_of_stock' : 'low_stock'}
                            text={isZero ? 'Out of Stock' : 'Low Stock'}
                          />
                        </td>
                        <td style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            onClick={() => openReceiveBatchFor(item, true)}
                          >
                            <Plus size={13} />
                            <span>Replenish (+{item.recommendedReorderQty})</span>
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* VIEW 3: SUPPLIER PURCHASE INVOICES / GRN LOG (SCRUM-25)             */}
      {/* =================================================================== */}
      {activeView === 'purchases' && (
        <div className="card" style={{ padding: 0, overflowX: 'auto', margin: 0 }}>
          <div className="card-header" style={{ padding: '16px 20px', margin: 0, flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 className="card-title" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Receipt size={16} />
                <span>Supplier Purchase Invoices &amp; GRN Batch Log</span>
              </h3>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                History of stock batches received from suppliers with GRN / Supplier Invoice references
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <input
                type="text"
                className="form-input"
                style={{ width: '220px', padding: '6px 10px', fontSize: '12px' }}
                placeholder="Search GRN #, Batch #, or Part..."
                value={purchaseSearch}
                onChange={(e) => setPurchaseSearch(e.target.value)}
              />
              <select
                className="form-select"
                style={{ width: 'auto', minWidth: '180px', padding: '6px 10px', fontSize: '12px' }}
                value={purchaseFilterSupplierId}
                onChange={(e) => setPurchaseFilterSupplierId(e.target.value)}
              >
                <option value="">All Suppliers</option>
                {allSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          </div>

          {purchaseBatches.length === 0 ? (
            <div style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No supplier purchase batches match the selected filters.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Received Date</th>
                  <th>GRN / Batch No</th>
                  <th>Supplier</th>
                  <th>Part &amp; SKU</th>
                  <th>Received / Left</th>
                  <th>Unit Cost</th>
                  <th style={{ textAlign: 'right' }}>Total Cost</th>
                </tr>
              </thead>
              <tbody>
                {purchaseBatches.map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontSize: '12px', color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>{b.receivedAt}</td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div style={{ fontWeight: 700, color: 'var(--primary)', fontFamily: 'monospace', fontSize: '12px' }}>
                        {b.supplierDocumentNo || '—'}
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace', marginTop: '1px' }}>
                        {b.batchNo}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>{b.supplierName}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{b.itemName}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'monospace' }}>{b.itemSku}</div>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: 700 }}>{b.receivedQty}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}> rcvd • </span>
                      <span style={{ color: b.remainingQty > 0 ? 'var(--success-text)' : 'var(--text-muted)', fontWeight: 700 }}>
                        {b.remainingQty} left
                      </span>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>Rs. {Number(b.unitCost || 0).toLocaleString()}</td>
                    <td style={{ fontWeight: 800, whiteSpace: 'nowrap', textAlign: 'right' }}>
                      Rs. {Math.round(b.totalCost || 0).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Item Detail / Batch Breakdown Modal */}
      {selectedItemDetail && (
        <Modal
          isOpen={true}
          title={`Inventory Batches for: ${selectedItemDetail.name}`}
          size="lg"
          onClose={() => setSelectedItemDetail(null)}
          footer={
            <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%' }}>
              <button
                type="button"
                className="btn btn-secondary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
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
              </button>
              <button
                type="button"
                className="btn btn-primary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
                onClick={() => openReceiveBatchFor(selectedItemDetail)}
              >
                <Plus size={14} />
                <span>Receive New Batch for this Item</span>
              </button>
            </div>
          }
        >
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px', marginBottom: '20px', padding: '14px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)' }}>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>TOTAL STOCK</div>
                <div style={{ fontWeight: 800, fontSize: '16px', color: selectedItemDetail.isLowStock ? 'var(--danger)' : 'var(--text-main)' }}>
                  {selectedItemDetail.totalStock} units
                </div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>SELLING PRICE</div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Rs. {selectedItemDetail.currentSellingPrice?.toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>STOCK VALUATION</div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>Rs. {Math.round(selectedItemDetail.totalCostValuation).toLocaleString()}</div>
              </div>
              <div>
                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600 }}>REORDER THRESHOLD</div>
                <div style={{ fontWeight: 700, fontSize: '14px' }}>{selectedItemDetail.minimumStockLevel} units</div>
              </div>
            </div>

            <h4 style={{ margin: '0 0 10px 0', fontSize: '14px', fontWeight: 700 }}>
              Batch Tracking (FIFO Cost Allocation)
            </h4>

            {selectedItemDetail.batches?.length === 0 ? (
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--text-muted)' }}>
                No stock batches received yet. Click &quot;+ Receive New Batch&quot; to add stock.
              </p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Batch No</th>
                    <th>Received Date</th>
                    <th>Supplier</th>
                    <th>GRN / Doc No</th>
                    <th>Unit Cost</th>
                    <th>Received Qty</th>
                    <th>Remaining Qty</th>
                    <th>Batch Status</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedItemDetail.batches.map((b) => (
                    <tr key={b.id}>
                      <td style={{ fontWeight: 700 }}>{b.batchNo}</td>
                      <td>{b.receivedAt}</td>
                      <td>{b.supplierName || '—'}</td>
                      <td>{b.supplierDocumentNo || '—'}</td>
                      <td style={{ fontWeight: 600 }}>Rs. {b.unitCost.toLocaleString()}</td>
                      <td>{b.receivedQty}</td>
                      <td style={{ fontWeight: 800, color: b.remainingQty > 0 ? 'var(--primary)' : 'var(--text-muted)' }}>
                        {b.remainingQty}
                      </td>
                      <td>
                        <Badge
                          status={b.remainingQty > 0 ? 'available' : 'off_duty'}
                          text={b.remainingQty > 0 ? 'Active Stock' : 'Depleted'}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsAddItemOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleCreateItem}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Saving...' : 'Save Item'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleCreateItem}>
            <div className="form-row">
              <div className="form-group" style={{ flex: 2 }}>
                <label className="form-label">Item Name <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  placeholder="e.g. Brake Pad Set, Synthetic Engine Oil 4L"
                  required
                  autoFocus
                />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">SKU / Item Code</label>
                <input
                  type="text"
                  className="form-input"
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                  placeholder="e.g. INV-1042"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Category</label>
                <select
                  className="form-select"
                  value={itemForm.category}
                  onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                >
                  {itemForm.category && !CATEGORIES.includes(itemForm.category) && (
                    <option value={itemForm.category}>{itemForm.category}</option>
                  )}
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {renderSupplierField(
                'item',
                'Default Supplier',
                itemForm.defaultSupplierId,
                (val) => setItemForm({ ...itemForm, defaultSupplierId: val })
              )}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Current Selling Price (Rs.) <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={itemForm.currentSellingPrice}
                  onChange={(e) => setItemForm({ ...itemForm, currentSellingPrice: e.target.value })}
                  placeholder="e.g. 5500"
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Reorder Level (Low Stock Alert)</label>
                <input
                  type="number"
                  className="form-input"
                  value={itemForm.minimumStockLevel}
                  onChange={(e) => setItemForm({ ...itemForm, minimumStockLevel: e.target.value })}
                  placeholder="e.g. 5"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Notes (Optional)</label>
              <input
                type="text"
                className="form-input"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                placeholder="Compatible models, shelf location, etc."
              />
            </div>

            {/* Optional Initial Stock Batch */}
            <div style={{ marginTop: '14px', padding: '14px', background: 'var(--bg-main)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
              <div style={{ fontWeight: 700, fontSize: '13px', marginBottom: '8px' }}>
                Initial Stock Batch (Optional)
              </div>
              <div className="form-row">
                <div className="form-group">
                  <label className="form-label">Initial Quantity in Stock</label>
                  <input
                    type="number"
                    step="any"
                    className="form-input"
                    value={itemForm.initialQty}
                    onChange={(e) => setItemForm({ ...itemForm, initialQty: e.target.value })}
                    placeholder="e.g. 10"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Unit Cost Price (Rs.)</label>
                  <input
                    type="number"
                    step="any"
                    className="form-input"
                    value={itemForm.initialUnitCost}
                    onChange={(e) => setItemForm({ ...itemForm, initialUnitCost: e.target.value })}
                    placeholder="e.g. 4200"
                  />
                </div>
              </div>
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsReceiveBatchOpen(false)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleReceiveBatch}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Receiving...' : 'Add Stock Batch'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleReceiveBatch}>
            <div className="form-group">
              <label className="form-label">Item / Part <span className="req">*</span></label>
              <select
                className="form-select"
                value={batchForm.inventoryItemId}
                onChange={(e) => setBatchForm({ ...batchForm, inventoryItemId: e.target.value })}
                required
              >
                <option value="">Select item...</option>
                {/* Prefer unfiltered `allItems` so GRN receiving works even when catalog search/category filters hide items. */}
                {(allItems.length > 0 ? allItems : items).map((i) => (
                  <option key={i.id} value={i.id}>
                    {i.name} ({i.sku}) • Current Stock: {i.totalStock}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Received Quantity <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={batchForm.receivedQty}
                  onChange={(e) => setBatchForm({ ...batchForm, receivedQty: e.target.value })}
                  placeholder="e.g. 20"
                  required
                  autoFocus
                />
              </div>
              <div className="form-group">
                <label className="form-label">Unit Cost Price (Rs.) <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={batchForm.unitCost}
                  onChange={(e) => setBatchForm({ ...batchForm, unitCost: e.target.value })}
                  placeholder="e.g. 3800"
                  required
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Received Date <span className="req">*</span></label>
                <input
                  type="date"
                  className="form-input"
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

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Batch No. (Optional)</label>
                <input
                  type="text"
                  className="form-input"
                  value={batchForm.batchNo}
                  onChange={(e) => setBatchForm({ ...batchForm, batchNo: e.target.value })}
                  placeholder="Auto-generated if empty"
                />
              </div>
              <div className="form-group">
                <label className="form-label">Supplier Invoice / GRN Document No.</label>
                <input
                  type="text"
                  className="form-input"
                  value={batchForm.supplierDocumentNo}
                  onChange={(e) => setBatchForm({ ...batchForm, supplierDocumentNo: e.target.value })}
                  placeholder="e.g. GRN-2026-89 / INV-4401"
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Expiry Date (Optional)</label>
                <input
                  type="date"
                  className="form-input"
                  value={batchForm.expiryDate}
                  onChange={(e) => setBatchForm({ ...batchForm, expiryDate: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Batch Notes (Optional)</label>
                <input
                  type="text"
                  className="form-input"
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setEditingItem(null)}
                disabled={isSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleUpdateItem}
                disabled={isSubmitting}
              >
                {isSubmitting ? 'Updating...' : 'Update Item Master'}
              </button>
            </>
          }
        >
          {formError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {formError}
            </div>
          )}
          <form onSubmit={handleUpdateItem}>
            <div className="form-row">
              <div className="form-group" style={{ flex: 2 }}>
                <label className="form-label">Item Name <span className="req">*</span></label>
                <input
                  type="text"
                  className="form-input"
                  value={itemForm.name}
                  onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })}
                  required
                />
              </div>
              <div className="form-group" style={{ flex: 1 }}>
                <label className="form-label">SKU / Code</label>
                <input
                  type="text"
                  className="form-input"
                  value={itemForm.sku}
                  onChange={(e) => setItemForm({ ...itemForm, sku: e.target.value })}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Category</label>
                <select
                  className="form-select"
                  value={itemForm.category}
                  onChange={(e) => setItemForm({ ...itemForm, category: e.target.value })}
                >
                  {itemForm.category && !CATEGORIES.includes(itemForm.category) && (
                    <option value={itemForm.category}>{itemForm.category}</option>
                  )}
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>

              {renderSupplierField(
                'editItem',
                'Default Supplier',
                itemForm.defaultSupplierId,
                (val) => setItemForm({ ...itemForm, defaultSupplierId: val })
              )}
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Selling Price (Rs.) <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={itemForm.currentSellingPrice}
                  onChange={(e) => setItemForm({ ...itemForm, currentSellingPrice: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Reorder Level (Low Stock Alert)</label>
                <input
                  type="number"
                  className="form-input"
                  value={itemForm.minimumStockLevel}
                  onChange={(e) => setItemForm({ ...itemForm, minimumStockLevel: e.target.value })}
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Notes (Optional)</label>
              <input
                type="text"
                className="form-input"
                value={itemForm.notes}
                onChange={(e) => setItemForm({ ...itemForm, notes: e.target.value })}
                placeholder="Compatible models, shelf location, etc."
              />
            </div>
          </form>
        </Modal>
      )}

      {/* Add / Edit Supplier Modal (SCRUM-24 & SCRUM-29) */}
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
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setIsAddSupplierOpen(false)
                  setEditingSupplier(null)
                }}
                disabled={isSupplierSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleSaveSupplier}
                disabled={isSupplierSubmitting}
              >
                {isSupplierSubmitting ? 'Saving...' : editingSupplier ? 'Update Supplier' : 'Save Supplier'}
              </button>
            </>
          }
        >
          {supplierFormError && (
            <div style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px', borderRadius: '6px', fontSize: '12px', marginBottom: '14px' }}>
              {supplierFormError}
            </div>
          )}

          <form onSubmit={handleSaveSupplier}>
            <div className="form-group">
              <label className="form-label">
                Supplier / Vendor Name <span className="req">*</span>
              </label>
              <input
                type="text"
                className="form-input"
                value={supplierForm.name}
                onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })}
                placeholder="e.g. Dimo Lanka Auto Parts, United Motors"
                required
                autoFocus
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Contact Phone (Sri Lanka 10-digit)</label>
                <input
                  type="text"
                  className="form-input"
                  value={supplierForm.phone}
                  onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })}
                  placeholder="e.g. 011 234 5678 or 077 123 4567"
                />
              </div>

              <div className="form-group">
                <label className="form-label">Address / Location</label>
                <input
                  type="text"
                  className="form-input"
                  value={supplierForm.address}
                  onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })}
                  placeholder="e.g. Panchikawatta, Colombo 10"
                />
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Notes (Optional)</label>
              <textarea
                className="form-input"
                rows="2"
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
