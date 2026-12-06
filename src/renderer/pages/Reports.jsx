import React, { useEffect, useState } from 'react'
import {
  BarChart3,
  ClipboardList,
  Receipt,
  Package,
  Wrench,
  Plus,
  X,
  Calculator
} from 'lucide-react'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'

const pad2 = (n) => String(n).padStart(2, '0')
const localDateString = (d = new Date()) =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const todayLocal = () => localDateString(new Date())
const addDaysLocal = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00`)
  d.setDate(d.getDate() + days)
  return localDateString(d)
}

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return ''
  const str = String(value)
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

const downloadCsvFile = (filename, rows) => {
  const csvContent = '\uFEFF' + rows.map((row) => row.map(escapeCsvCell).join(',')).join('\r\n')
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}

export const Reports = () => {
  const todayStr = todayLocal()
  const [activeTab, setActiveTab] = useState('daily') // 'daily', 'jobs', 'sales', 'inventory', 'mechanics'

  // Daily Summary State
  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [dailyData, setDailyData] = useState(null)
  const [dailyLoading, setDailyLoading] = useState(true)

  // Add Expense Modal
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false)
  const [expenseCategories, setExpenseCategories] = useState([])
  const [expenseForm, setExpenseForm] = useState({
    expenseDate: todayStr,
    category: 'Workshop Consumables',
    description: '',
    amount: '',
    referenceNo: ''
  })
  const [expenseSubmitting, setExpenseSubmitting] = useState(false)

  // Daily Cash-Up State (UX-23)
  const [cashUpDate, setCashUpDate] = useState(todayStr)
  const [cashUpData, setCashUpData] = useState(null)
  const [cashUpLoading, setCashUpLoading] = useState(false)
  const [cashCountedInput, setCashCountedInput] = useState('')
  const [cashUpNotes, setCashUpNotes] = useState('')
  const [cashUpSaving, setCashUpSaving] = useState(false)
  const [cashUpFeedback, setCashUpFeedback] = useState('')
  const [stationNameSetting, setStationNameSetting] = useState('')

  // Drill-down drawer/modal state (UX-24)
  const [drilldown, setDrilldown] = useState(null)

  // Other Reports State
  const [jobsReport, setJobsReport] = useState(null)
  const [salesReport, setSalesReport] = useState(null)
  const [inventoryReport, setInventoryReport] = useState(null)
  const [mechanicsReport, setMechanicsReport] = useState([])
  const [dateRange, setDateRange] = useState({ from: '', to: '' })
  const [reportError, setReportError] = useState('')
  const [reportLoading, setReportLoading] = useState(false)

  const applyDatePreset = (preset) => {
    const endStr = todayLocal()
    if (preset === 'all') {
      setDateRange({ from: '', to: '' })
      return
    }
    if (preset === 'today') {
      setDateRange({ from: endStr, to: endStr })
      return
    }
    if (preset === 'thisWeek') {
      const now = new Date(`${endStr}T00:00:00`)
      const daysSinceMonday = now.getDay() === 0 ? 6 : now.getDay() - 1
      setDateRange({ from: addDaysLocal(endStr, -daysSinceMonday), to: endStr })
      return
    }
    if (preset === '7days') {
      setDateRange({ from: addDaysLocal(endStr, -6), to: endStr })
      return
    }
    if (preset === 'month') {
      const startStr = `${endStr.slice(0, 7)}-01`
      setDateRange({ from: startStr, to: endStr })
      return
    }
    if (preset === 'lastMonth') {
      const now = new Date(`${endStr}T00:00:00`)
      const firstOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1)
      const lastOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0)
      setDateRange({
        from: localDateString(firstOfLastMonth),
        to: localDateString(lastOfLastMonth)
      })
      return
    }
    if (preset === '30days') {
      setDateRange({ from: addDaysLocal(endStr, -29), to: endStr })
    }
  }

  const loadDailySummary = async () => {
    try {
      setDailyLoading(true)
      const data = await window.omega.reports.dailySummary(selectedDate)
      setDailyData(data)
      const cats = await window.omega.expenses.getCategories()
      setExpenseCategories(cats)
    } catch (err) {
      console.error('Failed to load daily summary:', err)
    } finally {
      setDailyLoading(false)
    }
  }

  const loadOtherReports = async () => {
    setReportError('')
    if (dateRange.from && dateRange.to && dateRange.from > dateRange.to) {
      setReportError('Start date (From) cannot be later than End date (To).')
      return
    }
    try {
      setReportLoading(true)
      const filters = {
        dateFrom: dateRange.from || null,
        dateTo: dateRange.to || null
      }

      if (activeTab === 'jobs') {
        const data = await window.omega.reports.jobCards(filters)
        setJobsReport(data)
      } else if (activeTab === 'sales') {
        const data = await window.omega.reports.sales(filters)
        setSalesReport(data)
      } else if (activeTab === 'inventory') {
        const data = await window.omega.reports.inventory()
        setInventoryReport(data)
      } else if (activeTab === 'mechanics') {
        const data = await window.omega.reports.mechanicPerformance(filters)
        setMechanicsReport(data)
      }
    } catch (err) {
      console.error('Failed to load report:', err)
      setReportError(err.message || 'Failed to load report.')
    } finally {
      setReportLoading(false)
    }
  }

  const loadCashUp = async () => {
    try {
      setCashUpLoading(true)
      setCashUpFeedback('')
      const [data, allSettings] = await Promise.all([
        window.omega.reports.dailyClose({ date: cashUpDate }),
        window.omega.settings.getAll().catch(() => null)
      ])
      setCashUpData(data)
      if (allSettings && allSettings.station_name) {
        setStationNameSetting(allSettings.station_name)
      }
      if (data?.existingClose && data.existingClose.cashCounted !== undefined) {
        setCashCountedInput(String(data.existingClose.cashCounted))
        setCashUpNotes(data.existingClose.notes || '')
      } else {
        setCashCountedInput('')
        setCashUpNotes('')
      }
    } catch (err) {
      console.error('Failed to load daily cash-up:', err)
      setReportError(err.message || 'Failed to load daily cash-up.')
    } finally {
      setCashUpLoading(false)
    }
  }

  const handleCloseDay = async () => {
    setCashUpFeedback('')
    const counted = Number(String(cashCountedInput).trim())
    if (String(cashCountedInput).trim() === '' || !Number.isFinite(counted) || counted < 0) {
      setCashUpFeedback('Please enter a valid non-negative Cash Counted amount.')
      return
    }
    let force = false
    if (cashUpData?.existingClose) {
      const ok = window.confirm(
        `Day close was already recorded for ${cashUpDate}. Do you want to overwrite it with the new count?`
      )
      if (!ok) return
      force = true
    }
    try {
      setCashUpSaving(true)
      await window.omega.reports.saveDailyClose({
        date: cashUpDate,
        cashCounted: counted,
        notes: cashUpNotes,
        force
      })
      setCashUpFeedback(`Day close saved for ${cashUpDate}.`)
      loadCashUp()
    } catch (err) {
      setCashUpFeedback(err.message || 'Failed to save day close.')
    } finally {
      setCashUpSaving(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'daily') {
      loadDailySummary()
    } else if (activeTab === 'cashup') {
      loadCashUp()
    } else {
      loadOtherReports()
    }
  }, [activeTab, selectedDate, cashUpDate, dateRange])

  const handleExportExcelCsv = () => {
    const stamp = activeTab === 'daily' ? selectedDate : (dateRange.from || todayStr)

    if (activeTab === 'daily' && dailyData) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - DAILY FINANCIAL SUMMARY REPORT'],
        ['Report Date', dailyData.date],
        [],
        ['METRIC', 'AMOUNT (LKR)'],
        ['Service / Labour Revenue', dailyData.serviceRevenue],
        ['Parts Sales Revenue', dailyData.partsRevenue],
        ['Invoice Discounts Given', -(dailyData.totalDiscount || 0)],
        ['Total Net Revenue', dailyData.netBilledRevenue ?? dailyData.totalRevenue],
        ['Parts FIFO COGS', dailyData.partsCogs],
        ['Gross profit (after discounts)', dailyData.grossProfit],
        ['Operating Expenses', dailyData.operatingExpenses],
        ['Net Operating Profit', dailyData.netProfit],
        ['Cash Collected (Payments)', dailyData.cashCollected],
        [],
        ['INVOICES ISSUED ON DATE'],
        ['Invoice No', 'Job No', 'Customer Name', 'Vehicle Reg No', 'Total (LKR)', 'Payment Status'],
        ...(dailyData.dailyInvoices || []).map((inv) => [
          inv.invoiceNo,
          inv.jobNo,
          inv.customerName,
          inv.registrationNo,
          inv.total,
          inv.paymentStatus
        ]),
        [],
        ['OPERATING EXPENSES ON DATE'],
        ['Category', 'Description', 'Reference No', 'Amount (LKR)'],
        ...(dailyData.dailyExpenses || []).map((exp) => [
          exp.category,
          exp.description,
          exp.referenceNo || '',
          exp.amount
        ])
      ]
      downloadCsvFile(`Omega_Daily_Summary_${stamp}.csv`, rows)
      return
    }

    if (activeTab === 'jobs' && jobsReport) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - JOB CARDS REPORT'],
        ['Date Filter', `${dateRange.from || 'All'} to ${dateRange.to || 'All'}`],
        ['Total Jobs', jobsReport.summary.total, 'Completed', jobsReport.summary.completed, 'Total Billed (LKR)', jobsReport.summary.totalBilled],
        [],
        ['Job ID', 'Customer', 'Vehicle Reg No', 'Technician', 'Status', 'Billed Amount (LKR)', 'Opened Date'],
        ...(jobsReport.rows || []).map((r) => [
          r.jobNo,
          r.customerName,
          r.registrationNo,
          r.mechanicName || 'Unassigned',
          r.status,
          r.billAmount || 0,
          r.openedAt ? r.openedAt.slice(0, 10) : ''
        ])
      ]
      downloadCsvFile(`Omega_Job_Cards_Report_${stamp}.csv`, rows)
      return
    }

    if (activeTab === 'sales' && salesReport) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - SALES & REVENUE REPORT'],
        ['Date Filter', `${dateRange.from || 'All'} to ${dateRange.to || 'All'}`],
        ['Total Invoiced Sales (LKR)', salesReport.totalSales, 'Parts COGS (LKR)', salesReport.totalCogs, 'Gross profit (after discounts) (LKR)', salesReport.grossProfit],
        [],
        ['Invoice No', 'Customer', 'Vehicle Reg No', 'Subtotal (LKR)', 'Discount (LKR)', 'Grand Total (LKR)', 'Parts COGS (LKR)', 'Payment Status', 'Issued Date'],
        ...(salesReport.rows || []).map((r) => [
          r.invoiceNo,
          r.customerName,
          r.registrationNo,
          r.subtotal,
          r.discount,
          r.total,
          r.partsCogs,
          r.paymentStatus,
          r.issuedAt ? r.issuedAt.slice(0, 10) : ''
        ])
      ]
      downloadCsvFile(`Omega_Sales_Report_${stamp}.csv`, rows)
      return
    }

    if (activeTab === 'inventory' && inventoryReport) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - INVENTORY VALUATION REPORT'],
        ['Generated Date', todayStr],
        ['Total Catalog Items', inventoryReport.totalItems, 'Total Cost Valuation (LKR)', Math.round(inventoryReport.totalValuation), 'Potential Sales Value (LKR)', Math.round(inventoryReport.totalPotential)],
        [],
        ['SKU', 'Item Name', 'Category', 'In Stock Qty', 'Min Stock Level', 'Selling Price (LKR)', 'Valuation at Cost (LKR)', 'Potential Sales Value (LKR)'],
        ...(inventoryReport.rows || []).map((r) => [
          r.sku,
          r.name,
          r.category,
          r.currentStock,
          r.minStock,
          r.sellingPrice,
          Math.round(r.valuationAtCost),
          Math.round(r.potentialSalesValue)
        ])
      ]
      downloadCsvFile(`Omega_Inventory_Valuation_${todayStr}.csv`, rows)
      return
    }

    if (activeTab === 'mechanics' && mechanicsReport) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - MECHANIC PERFORMANCE REPORT'],
        ['Date Filter', `${dateRange.from || 'All'} to ${dateRange.to || 'All'}`],
        [],
        ['Technician Name', 'Specialty', 'Availability Status', 'Total Assigned Jobs', 'Completed Jobs', 'Active Jobs', 'Total Revenue Handled (LKR)'],
        ...(mechanicsReport || []).map((m) => [
          m.name,
          m.specialty || '',
          m.availabilityStatus,
          m.totalAssignedJobs,
          m.completedJobs,
          m.activeJobs,
          m.totalRevenueHandled
        ])
      ]
      downloadCsvFile(`Omega_Mechanic_Performance_${stamp}.csv`, rows)
    }
  }

  const handleExportPdfPrint = () => {
    window.print()
  }

  const handleAddExpense = async (e) => {
    e.preventDefault()
    const amt = parseFloat(expenseForm.amount)
    if (!expenseForm.description.trim() || isNaN(amt) || amt <= 0) {
      alert('Please provide a description and a valid positive amount.')
      return
    }

    try {
      setExpenseSubmitting(true)
      await window.omega.expenses.create({
        expenseDate: expenseForm.expenseDate || selectedDate,
        category: expenseForm.category,
        description: expenseForm.description.trim(),
        amount: amt,
        referenceNo: expenseForm.referenceNo.trim()
      })
      setIsExpenseModalOpen(false)
      setExpenseForm({
        expenseDate: selectedDate,
        category: expenseCategories[0] || 'Workshop Consumables',
        description: '',
        amount: '',
        referenceNo: ''
      })
      loadDailySummary()
    } catch (err) {
      alert(err.message || 'Failed to add expense.')
    } finally {
      setExpenseSubmitting(false)
    }
  }

  const handleDeleteExpense = async (id) => {
    if (window.confirm('Delete this expense entry?')) {
      try {
        await window.omega.expenses.remove(id)
        loadDailySummary()
      } catch (err) {
        alert(err.message || 'Failed to delete expense.')
      }
    }
  }

  // Pure SVG Trend Chart calculations
  const renderTrendChart = () => {
    if (!dailyData || !dailyData.trendDays || dailyData.trendDays.length === 0) return null

    const days = dailyData.trendDays
    const maxVal = Math.max(
      ...days.map((d) => Math.max(d.revenue, d.cogs + d.expenses, d.netProfit, 1000))
    )

    const chartWidth = 560
    const chartHeight = 180
    const padding = 30
    const barWidth = 18
    const groupWidth = (chartWidth - padding * 2) / days.length

    return (
      <svg width="100%" height={chartHeight + 40} viewBox={`0 0 ${chartWidth} ${chartHeight + 40}`}>
        {/* Horizontal grid lines */}
        {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
          const y = chartHeight - padding - ratio * (chartHeight - padding * 2)
          return (
            <g key={idx}>
              <line x1={padding} y1={y} x2={chartWidth - padding} y2={y} stroke="#E4E9F2" strokeDasharray="3 3" />
              <text x={padding - 4} y={y + 3} textAnchor="end" fontSize="9" fill="#9AA6B8">
                {Math.round((maxVal * ratio) / 1000)}k
              </text>
            </g>
          )
        })}

        {/* Day Bars */}
        {days.map((d, idx) => {
          const groupX = padding + idx * groupWidth + groupWidth / 2
          const revHeight = ((d.revenue || 0) / maxVal) * (chartHeight - padding * 2)
          const costHeight = (((d.cogs || 0) + (d.expenses || 0)) / maxVal) * (chartHeight - padding * 2)
          const profitHeight = (Math.max(0, d.netProfit || 0) / maxVal) * (chartHeight - padding * 2)

          const isCurrent = d.date === selectedDate

          return (
            <g key={idx}>
              {/* Revenue bar */}
              <rect
                x={groupX - barWidth * 1.5}
                y={chartHeight - padding - revHeight}
                width={barWidth * 0.9}
                height={Math.max(2, revHeight)}
                fill="#4361EE"
                rx="3"
              />
              {/* Cost/Expense bar */}
              <rect
                x={groupX - barWidth * 0.5}
                y={chartHeight - padding - costHeight}
                width={barWidth * 0.9}
                height={Math.max(2, costHeight)}
                fill="#E35757"
                rx="3"
              />
              {/* Profit bar */}
              <rect
                x={groupX + barWidth * 0.5}
                y={chartHeight - padding - profitHeight}
                width={barWidth * 0.9}
                height={Math.max(2, profitHeight)}
                fill="#2FB171"
                rx="3"
              />

              {/* Date Label */}
              <text
                x={groupX}
                y={chartHeight + 14}
                textAnchor="middle"
                fontSize="10"
                fontWeight={isCurrent ? '700' : '400'}
                fill={isCurrent ? '#4361EE' : '#6B778C'}
              >
                {d.date.slice(5)}
              </text>
            </g>
          )
        })}
      </svg>
    )
  }

  return (
    <div className="content-scrollable">
      {/* Top Report Tab Navigation & Export Buttons (SCRUM-27) */}
      <div className="toolbar no-print" style={{ marginBottom: '12px' }}>
        <div className="filter-chips">
          <button
            type="button"
            className={`chip ${activeTab === 'daily' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('daily')}
          >
            <BarChart3 size={14} />
            <span>Daily Financial Summary</span>
          </button>
          <button
            type="button"
            className={`chip ${activeTab === 'jobs' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('jobs')}
          >
            <ClipboardList size={14} />
            <span>Job Cards Report</span>
          </button>
          <button
            type="button"
            className={`chip ${activeTab === 'sales' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('sales')}
          >
            <Receipt size={14} />
            <span>Sales &amp; Revenue</span>
          </button>
          <button
            type="button"
            className={`chip ${activeTab === 'inventory' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('inventory')}
          >
            <Package size={14} />
            <span>Inventory Valuation</span>
          </button>
          <button
            type="button"
            className={`chip ${activeTab === 'mechanics' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('mechanics')}
          >
            <Wrench size={14} />
            <span>Mechanic Performance</span>
          </button>
          <button
            type="button"
            className={`chip ${activeTab === 'cashup' ? 'active' : ''}`}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            onClick={() => setActiveTab('cashup')}
          >
            <Calculator size={14} />
            <span>End-of-Day Cash-Up</span>
          </button>
        </div>

        {/* Export Actions (SCRUM-27: Export report as PDF or Excel) */}
        <div style={{ display: 'flex', gap: '8px' }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportExcelCsv}
          >
            📊 Export Excel (.CSV)
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={handleExportPdfPrint}
          >
            🖨️ Export PDF / Print
          </button>
        </div>
      </div>

      {/* Date Filter & Quick Presets Toolbar (SCRUM-30) */}
      <div className="toolbar no-print" style={{ marginBottom: '18px', background: '#FFFFFF', padding: '10px 16px', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)' }}>
        {activeTab === 'daily' ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>REPORT DATE:</span>
            <input
              type="date"
              className="form-input"
              style={{ width: 'auto', padding: '5px 10px', fontSize: '12px' }}
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setSelectedDate(todayStr)}
            >
              Today
            </button>
          </div>
        ) : activeTab === 'cashup' ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>CASH-UP DATE:</span>
              <input
                type="date"
                className="form-input"
                style={{ width: 'auto', padding: '5px 10px', fontSize: '12px' }}
                value={cashUpDate}
                onChange={(e) => setCashUpDate(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCashUpDate(todayStr)}
              >
                Today
              </button>
            </div>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                setExpenseForm((prev) => ({ ...prev, expenseDate: cashUpDate }))
                setIsExpenseModalOpen(true)
              }}
            >
              + Record Expense
            </button>
          </div>
        ) : activeTab === 'inventory' ? (
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: 600 }}>
            Real-time FIFO stock valuation across all active warehouse batches (as of {todayStr})
          </div>
        ) : (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', flexWrap: 'wrap', gap: '10px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-muted)' }}>DATE RANGE:</span>
              <input
                type="date"
                className="form-input"
                style={{ width: 'auto', padding: '5px 8px', fontSize: '12px' }}
                value={dateRange.from}
                onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
              />
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>to</span>
              <input
                type="date"
                className="form-input"
                style={{ width: 'auto', padding: '5px 8px', fontSize: '12px' }}
                value={dateRange.to}
                onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
              />
            </div>

            <div className="filter-chips">
              <button type="button" className="chip" onClick={() => applyDatePreset('today')}>
                Today
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('thisWeek')}>
                This Week
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('7days')}>
                Last 7 Days
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('month')}>
                This Month
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('lastMonth')}>
                Last Month
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('30days')}>
                Last 30 Days
              </button>
              <button type="button" className="chip" onClick={() => applyDatePreset('all')}>
                All Time
              </button>
            </div>
          </div>
        )}
      </div>

      {reportError && (
        <div className="no-print" style={{ background: 'var(--danger-bg)', color: 'var(--danger-text)', padding: '10px 14px', borderRadius: '8px', marginBottom: '16px', fontSize: '13px', fontWeight: 600 }}>
          ⚠️ {reportError}
        </div>
      )}

      {/* Printable Report Container */}
      <div className="print-target">
        {/* Official Report Header shown when printing to PDF */}
        <div className="print-only-header">
          <div style={{ fontSize: '18px', fontWeight: 800 }}>OMEGA ENGINEERS SERVICE STATION</div>
          <div style={{ fontSize: '13px', fontWeight: 700, marginTop: '2px' }}>
            {activeTab === 'daily' && `Daily Financial Summary Report (${selectedDate})`}
            {activeTab === 'jobs' && `Job Cards Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
            {activeTab === 'sales' && `Sales & Revenue Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
            {activeTab === 'inventory' && `Inventory FIFO Valuation Report (${todayStr})`}
            {activeTab === 'mechanics' && `Mechanic Performance Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
            {activeTab === 'cashup' && `End-of-Day Cash-Up Sheet (${cashUpDate})`}
          </div>
        </div>

        {/* DAILY SUMMARY TAB */}
        {activeTab === 'daily' && (
          <div>
            {dailyLoading || !dailyData ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Calculating daily financial metrics...
              </div>
            ) : (
              <div>
                {/* Daily KPI Cards Row (clickable drill-down UX-24) */}
                <div className="kpi-grid">
                  <div
                    className="kpi-card"
                    style={{ '--accent-color': 'var(--primary)', cursor: 'pointer' }}
                    title="Click to inspect invoices behind today's revenue"
                    onClick={() => setDrilldown({
                      title: `Invoices Issued on ${dailyData.date} (${dailyData.dailyInvoices?.length || 0})`,
                      type: 'invoices',
                      rows: dailyData.dailyInvoices || []
                    })}
                  >
                    <div className="kpi-label">Total Net Revenue</div>
                    <div className="kpi-value" style={{ color: 'var(--primary)' }}>
                      Rs. {(dailyData.netBilledRevenue ?? dailyData.totalRevenue).toLocaleString()}
                    </div>
                    <div className="kpi-subtext">
                      {dailyData.totalDiscount > 0
                        ? `After Rs. ${dailyData.totalDiscount.toLocaleString()} discounts • Click to view`
                        : 'Services + Parts Sales • Click to view'}
                    </div>
                  </div>

                  <div className="kpi-card" style={{ '--accent-color': 'var(--warning)' }}>
                    <div className="kpi-label">Parts FIFO COGS</div>
                    <div className="kpi-value" style={{ color: 'var(--warning-text)' }}>
                      Rs. {dailyData.partsCogs.toLocaleString()}
                    </div>
                    <div className="kpi-subtext">Actual batch cost of sold parts</div>
                  </div>

                  <div
                    className="kpi-card"
                    style={{ '--accent-color': 'var(--danger)', cursor: 'pointer' }}
                    title="Click to inspect today's operating expenses"
                    onClick={() => setDrilldown({
                      title: `Operating Expenses on ${dailyData.date} (${dailyData.dailyExpenses?.length || 0})`,
                      type: 'expenses',
                      rows: dailyData.dailyExpenses || []
                    })}
                  >
                    <div className="kpi-label">Operating Expenses</div>
                    <div className="kpi-value" style={{ color: 'var(--danger)' }}>
                      Rs. {dailyData.operatingExpenses.toLocaleString()}
                    </div>
                    <div className="kpi-subtext">Utilities, Labour, Consumables • Click to view</div>
                  </div>

                  <div className="kpi-card" style={{ '--accent-color': 'var(--success)' }}>
                    <div className="kpi-label">Net Profit</div>
                    <div
                      className="kpi-value"
                      style={{ color: dailyData.netProfit >= 0 ? 'var(--success-text)' : 'var(--danger)' }}
                    >
                      Rs. {dailyData.netProfit.toLocaleString()}
                    </div>
                    <div className="kpi-subtext">Revenue - COGS - Expenses</div>
                  </div>

                  <div className="kpi-card" style={{ '--accent-color': '#0284C7' }}>
                    <div className="kpi-label">Cash Collected</div>
                    <div className="kpi-value" style={{ color: '#0284C7' }}>
                      Rs. {dailyData.cashCollected.toLocaleString()}
                    </div>
                    <div className="kpi-subtext">Actual payments received</div>
                  </div>
                </div>

                {/* Middle Section: 7-Day Trend Chart & Financial Statement */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: '20px', marginBottom: '24px' }}>
                  {/* Trend Chart */}
                  <div className="card" style={{ margin: 0 }}>
                    <div className="card-header">
                      <div>
                        <h3 className="card-title">7-Day Financial Performance Trend</h3>
                        <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                          Comparison of Revenue, Cost/Expenses, and Net Profit
                        </div>
                      </div>
                    </div>

                    <div style={{ padding: '10px 0' }}>
                      {renderTrendChart()}
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'center',
                        gap: '20px',
                        fontSize: '11px',
                        fontWeight: 600,
                        paddingTop: '8px',
                        borderTop: '1px solid var(--border-subtle)'
                      }}
                    >
                      <span style={{ color: '#4361EE', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '10px', height: '10px', background: '#4361EE', borderRadius: '2px' }} />
                        Revenue
                      </span>
                      <span style={{ color: '#E35757', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '10px', height: '10px', background: '#E35757', borderRadius: '2px' }} />
                        COGS + Expenses
                      </span>
                      <span style={{ color: '#2FB171', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <span style={{ width: '10px', height: '10px', background: '#2FB171', borderRadius: '2px' }} />
                        Net Profit
                      </span>
                    </div>
                  </div>

                  {/* Financial Statement Breakdown */}
                  <div className="card" style={{ margin: 0 }}>
                    <div className="card-header">
                      <h3 className="card-title">Summary Breakdown ({dailyData.date})</h3>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Service / Labour Revenue:</span>
                        <strong>Rs. {dailyData.serviceRevenue.toLocaleString()}</strong>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Parts Sales Revenue:</span>
                        <strong>Rs. {dailyData.partsRevenue.toLocaleString()}</strong>
                      </div>

                      {dailyData.totalDiscount > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--danger)' }}>
                          <span>Less: Invoice Discounts:</span>
                          <span>- Rs. {dailyData.totalDiscount.toLocaleString()}</span>
                        </div>
                      )}

                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--border-color)', fontWeight: 700, color: 'var(--primary)' }}>
                        <span>Total Net Revenue:</span>
                        <span>Rs. {(dailyData.netBilledRevenue ?? dailyData.totalRevenue).toLocaleString()}</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--warning-text)' }}>
                        <span>Less: Parts FIFO COGS:</span>
                        <span>- Rs. {dailyData.partsCogs.toLocaleString()}</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderTop: '1px solid var(--border-subtle)', fontWeight: 700 }}>
                        <span>Gross profit (after discounts):</span>
                        <span>Rs. {dailyData.grossProfit.toLocaleString()}</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--danger)' }}>
                        <span>Less: Operating Expenses:</span>
                        <span>- Rs. {dailyData.operatingExpenses.toLocaleString()}</span>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '16px',
                          fontWeight: 800,
                          color: dailyData.netProfit >= 0 ? 'var(--success-text)' : 'var(--danger)',
                          paddingTop: '10px',
                          borderTop: '2px solid var(--border-color)'
                        }}
                      >
                        <span>Net Operating Profit:</span>
                        <span>Rs. {dailyData.netProfit.toLocaleString()}</span>
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '6px', padding: '8px 10px', background: '#F0F9FF', borderRadius: '6px', color: '#0369A1', fontSize: '12px', fontWeight: 600 }}>
                        <span>Cash Collected (Payments):</span>
                        <strong>Rs. {dailyData.cashCollected.toLocaleString()}</strong>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Bottom Section: Invoices on Date & Expenses on Date */}
                <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 1fr', gap: '20px' }}>
                  {/* Invoices on Date */}
                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Invoices Issued on {dailyData.date}</h3>
                    </div>
                    {dailyData.dailyInvoices?.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px', padding: '10px 0' }}>
                        No invoices issued on this date.
                      </p>
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Invoice No</th>
                            <th>Customer</th>
                            <th>Vehicle</th>
                            <th>Total</th>
                            <th>Status</th>
                          </tr>
                        </thead>
                        <tbody>
                          {dailyData.dailyInvoices.map((inv) => (
                            <tr key={inv.id}>
                              <td style={{ fontWeight: 700 }}>{inv.invoiceNo}</td>
                              <td>{inv.customerName}</td>
                              <td style={{ fontWeight: 600 }}>{inv.registrationNo}</td>
                              <td style={{ fontWeight: 700 }}>Rs. {inv.total.toLocaleString()}</td>
                              <td><Badge status={inv.paymentStatus} /></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Operating Expenses on Date */}
                  <div className="card">
                    <div className="card-header">
                      <h3 className="card-title">Operating Expenses Register</h3>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm no-print"
                        onClick={() => setIsExpenseModalOpen(true)}
                      >
                        + Record Expense
                      </button>
                    </div>
                    {dailyData.dailyExpenses?.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '13px', padding: '10px 0' }}>
                        No operating expenses recorded for this date.
                      </p>
                    ) : (
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Category</th>
                            <th>Description</th>
                            <th>Amount</th>
                            <th className="no-print" style={{ width: '40px' }}></th>
                          </tr>
                        </thead>
                        <tbody>
                          {dailyData.dailyExpenses.map((exp) => (
                            <tr key={exp.id}>
                              <td style={{ fontWeight: 600, fontSize: '12px' }}>{exp.category}</td>
                              <td style={{ color: 'var(--text-muted)' }}>{exp.description}</td>
                              <td style={{ fontWeight: 700, color: 'var(--danger)' }}>
                                Rs. {exp.amount.toLocaleString()}
                              </td>
                              <td className="no-print">
                                <button
                                  type="button"
                                  className="btn btn-danger btn-sm"
                                  style={{ padding: '2px 6px', fontSize: '10px' }}
                                  onClick={() => handleDeleteExpense(exp.id)}
                                >
                                  ✕
                                </button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* JOB CARDS REPORT TAB */}
        {activeTab === 'jobs' && (
          <div>
            {reportLoading || !jobsReport ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading job cards report...
              </div>
            ) : (
              <div>
                <div className="kpi-grid">
                  <div className="kpi-card" style={{ '--accent-color': 'var(--primary)' }}>
                    <div className="kpi-label">Total Jobs</div>
                    <div className="kpi-value">{jobsReport.summary.total}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--warning)' }}>
                    <div className="kpi-label">Pending</div>
                    <div className="kpi-value">{jobsReport.summary.pending}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--info)' }}>
                    <div className="kpi-label">In Progress</div>
                    <div className="kpi-value">{jobsReport.summary.inProgress}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--success)' }}>
                    <div className="kpi-label">Completed</div>
                    <div className="kpi-value">{jobsReport.summary.completed}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--danger)' }}>
                    <div className="kpi-label">Cancelled</div>
                    <div className="kpi-value">{jobsReport.summary.cancelled}</div>
                  </div>
                </div>

                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Job ID</th>
                        <th>Customer</th>
                        <th>Vehicle</th>
                        <th>Technician</th>
                        <th>Status</th>
                        <th>Billed Amount</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {jobsReport.rows.map((r) => (
                        <tr key={r.id}>
                          <td style={{ fontWeight: 700 }}>{r.jobNo}</td>
                          <td>{r.customerName}</td>
                          <td>{r.registrationNo}</td>
                          <td>{r.mechanicName || '—'}</td>
                          <td><Badge status={r.status} /></td>
                          <td style={{ fontWeight: 700 }}>Rs. {r.billAmount ? r.billAmount.toLocaleString() : '0'}</td>
                          <td style={{ color: 'var(--text-muted)' }}>{r.openedAt ? r.openedAt.slice(0, 10) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* SALES REPORT TAB */}
        {activeTab === 'sales' && (
          <div>
            {reportLoading || !salesReport ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading sales report...
              </div>
            ) : (
              <div>
                <div className="kpi-grid">
                  <div className="kpi-card" style={{ '--accent-color': 'var(--primary)' }}>
                    <div className="kpi-label">Total Invoiced Sales</div>
                    <div className="kpi-value">Rs. {salesReport.totalSales.toLocaleString()}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--warning)' }}>
                    <div className="kpi-label">Parts COGS</div>
                    <div className="kpi-value">Rs. {salesReport.totalCogs.toLocaleString()}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--success)' }}>
                    <div className="kpi-label">Gross profit (after discounts)</div>
                    <div className="kpi-value">Rs. {salesReport.grossProfit.toLocaleString()}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--text-main)' }}>
                    <div className="kpi-label">Invoices Count</div>
                    <div className="kpi-value">{salesReport.invoiceCount}</div>
                  </div>
                </div>

                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invoice No</th>
                        <th>Customer</th>
                        <th>Vehicle</th>
                        <th>Subtotal</th>
                        <th>Discount</th>
                        <th>Grand Total</th>
                        <th>COGS</th>
                        <th>Payment Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {salesReport.rows.map((r) => (
                        <tr key={r.id}>
                          <td style={{ fontWeight: 700 }}>{r.invoiceNo}</td>
                          <td>{r.customerName}</td>
                          <td>{r.registrationNo}</td>
                          <td>Rs. {r.subtotal.toLocaleString()}</td>
                          <td style={{ color: 'var(--danger)' }}>Rs. {r.discount.toLocaleString()}</td>
                          <td style={{ fontWeight: 800 }}>Rs. {r.total.toLocaleString()}</td>
                          <td style={{ color: 'var(--text-muted)' }}>Rs. {r.partsCogs.toLocaleString()}</td>
                          <td><Badge status={r.paymentStatus} /></td>
                          <td style={{ color: 'var(--text-muted)' }}>{r.issuedAt ? r.issuedAt.slice(0, 10) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* INVENTORY REPORT TAB */}
        {activeTab === 'inventory' && (
          <div>
            {reportLoading || !inventoryReport ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading inventory valuation...
              </div>
            ) : (
              <div>
                <div className="kpi-grid">
                  <div className="kpi-card" style={{ '--accent-color': 'var(--primary)' }}>
                    <div className="kpi-label">Catalog Items</div>
                    <div className="kpi-value">{inventoryReport.totalItems}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--warning)' }}>
                    <div className="kpi-label">Stock Valuation (Cost)</div>
                    <div className="kpi-value">Rs. {Math.round(inventoryReport.totalValuation).toLocaleString()}</div>
                  </div>
                  <div className="kpi-card" style={{ '--accent-color': 'var(--success)' }}>
                    <div className="kpi-label">Potential Sales Value</div>
                    <div className="kpi-value">Rs. {Math.round(inventoryReport.totalPotential).toLocaleString()}</div>
                  </div>
                  <div
                    className="kpi-card"
                    style={{ '--accent-color': 'var(--danger)', cursor: 'pointer' }}
                    title="Click to inspect items at or below minimum stock"
                    onClick={() => setDrilldown({
                      title: `Low-Stock Items (${inventoryReport.lowStockCount})`,
                      type: 'lowStock',
                      rows: (inventoryReport.rows || []).filter((r) => r.currentStock <= r.minStock)
                    })}
                  >
                    <div className="kpi-label">Low Stock Alerts</div>
                    <div className="kpi-value">{inventoryReport.lowStockCount}</div>
                  </div>
                </div>

                <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>SKU</th>
                        <th>Item Name</th>
                        <th>Category</th>
                        <th>In Stock Qty</th>
                        <th>Selling Price</th>
                        <th>Valuation (at Cost)</th>
                        <th>Sales Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {inventoryReport.rows.map((r) => (
                        <tr key={r.id}>
                          <td style={{ fontWeight: 700 }}>{r.sku}</td>
                          <td style={{ fontWeight: 600 }}>{r.name}</td>
                          <td>{r.category}</td>
                          <td style={{ fontWeight: 700, color: r.currentStock <= r.minStock ? 'var(--danger)' : 'var(--text-main)' }}>
                            {r.currentStock}
                          </td>
                          <td>Rs. {r.sellingPrice.toLocaleString()}</td>
                          <td style={{ fontWeight: 600 }}>Rs. {Math.round(r.valuationAtCost).toLocaleString()}</td>
                          <td style={{ fontWeight: 700 }}>Rs. {Math.round(r.potentialSalesValue).toLocaleString()}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}

        {/* MECHANIC PERFORMANCE TAB */}
        {activeTab === 'mechanics' && (
          <div>
            {reportLoading ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Loading technician performance...
              </div>
            ) : (
              <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Technician Name</th>
                      <th>Specialty</th>
                      <th>Availability Status</th>
                      <th>Total Assigned Jobs</th>
                      <th>Completed Jobs</th>
                      <th>Active Jobs</th>
                      <th>Total Service Revenue Handled</th>
                    </tr>
                  </thead>
                  <tbody>
                    {mechanicsReport.map((m) => (
                      <tr key={m.id}>
                        <td style={{ fontWeight: 700 }}>{m.name}</td>
                        <td>{m.specialty}</td>
                        <td><Badge status={m.availabilityStatus} /></td>
                        <td style={{ fontWeight: 600 }}>{m.totalAssignedJobs}</td>
                        <td style={{ fontWeight: 700, color: 'var(--success-text)' }}>{m.completedJobs}</td>
                        <td>{m.activeJobs}</td>
                        <td style={{ fontWeight: 800, color: 'var(--primary)' }}>
                          Rs. {m.totalRevenueHandled.toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {/* END-OF-DAY CASH-UP TAB (UX-23) */}
        {activeTab === 'cashup' && (
          <div>
            {cashUpLoading || !cashUpData ? (
              <div style={{ padding: '40px', textAlign: 'center', color: 'var(--text-muted)' }}>
                Calculating end-of-day cash-up...
              </div>
            ) : (() => {
              const countedNum = String(cashCountedInput).trim() !== '' ? Number(cashCountedInput) : NaN
              const hasCounted = Number.isFinite(countedNum) && countedNum >= 0
              const liveVariance = hasCounted ? Number((countedNum - cashUpData.cashExpected).toFixed(2)) : null
              return (
                <div className="card" style={{ maxWidth: '720px', margin: '0 auto' }}>
                  <div className="card-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <h3 className="card-title">
                        {stationNameSetting ? `${stationNameSetting} — ` : ''}End-of-Day Cash-Up ({cashUpData.date})
                      </h3>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                        Reconcile till cash against invoiced payments and daily expenses
                      </div>
                    </div>
                    {cashUpData.existingClose && (
                      <Badge status="paid" text={`Closed (${cashUpData.existingClose.closedAt?.slice(0, 10) || cashUpData.date})`} />
                    )}
                  </div>

                  <table className="data-table" style={{ marginBottom: '18px' }}>
                    <tbody>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Invoices Issued (Net Billed)</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          {cashUpData.invoicesIssued.count} invoices • Rs. {cashUpData.invoicesIssued.netBilled.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Discounts Given</td>
                        <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 600 }}>
                          Rs. {cashUpData.discountsGiven.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Payments — Cash</td>
                        <td style={{ textAlign: 'right', fontWeight: 700 }}>
                          Rs. {cashUpData.paymentsByMethod.cash.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Payments — Card</td>
                        <td style={{ textAlign: 'right' }}>
                          Rs. {cashUpData.paymentsByMethod.card.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Payments — Bank Transfer</td>
                        <td style={{ textAlign: 'right' }}>
                          Rs. {cashUpData.paymentsByMethod.bankTransfer.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Payments — Cheque / Other</td>
                        <td style={{ textAlign: 'right' }}>
                          Rs. {(cashUpData.paymentsByMethod.cheque + cashUpData.paymentsByMethod.other).toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Operating Expenses ({cashUpData.expenses.count})</td>
                        <td style={{ textAlign: 'right', color: 'var(--danger)', fontWeight: 700 }}>
                          - Rs. {cashUpData.expenses.total.toLocaleString()}
                        </td>
                      </tr>
                      <tr style={{ background: 'var(--bg-main)' }}>
                        <td style={{ fontWeight: 800 }}>Cash Expected in Till</td>
                        <td style={{ textAlign: 'right', fontWeight: 800, fontSize: '15px', color: 'var(--primary)' }}>
                          Rs. {cashUpData.cashExpected.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Credit Created (Unpaid Today)</td>
                        <td style={{ textAlign: 'right' }}>
                          {cashUpData.creditCreated.count} invoices • Rs. {cashUpData.creditCreated.total.toLocaleString()}
                        </td>
                      </tr>
                      <tr>
                        <td style={{ fontWeight: 600 }}>Voided Invoices Today</td>
                        <td style={{ textAlign: 'right' }}>
                          {cashUpData.voids.count} invoices • Rs. {cashUpData.voids.total.toLocaleString()}
                        </td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Cash Counted + Live Variance */}
                  <div style={{ padding: '14px', background: 'var(--bg-main)', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '16px' }}>
                    <div className="form-row">
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Cash Counted (Rs.)</label>
                        <input
                          type="number"
                          step="any"
                          className="form-input"
                          value={cashCountedInput}
                          onChange={(e) => setCashCountedInput(e.target.value)}
                          placeholder="Enter physical cash counted in drawer"
                        />
                      </div>
                      <div className="form-group" style={{ marginBottom: 0 }}>
                        <label className="form-label">Notes (Optional)</label>
                        <input
                          type="text"
                          className="form-input"
                          value={cashUpNotes}
                          onChange={(e) => setCashUpNotes(e.target.value)}
                          placeholder="e.g. Float kept in drawer"
                        />
                      </div>
                    </div>

                    {liveVariance !== null && (
                      <div
                        style={{
                          marginTop: '12px',
                          padding: '10px 12px',
                          borderRadius: '6px',
                          fontWeight: 800,
                          fontSize: '14px',
                          background: liveVariance === 0 ? '#ECFDF5' : '#FEF2F2',
                          color: liveVariance === 0 ? '#197B4B' : '#DC2626',
                          display: 'flex',
                          justifyContent: 'space-between'
                        }}
                      >
                        <span>Variance (Counted − Expected):</span>
                        <span>
                          Rs. {liveVariance >= 0 ? `+${liveVariance.toFixed(2)}` : liveVariance.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>

                  {cashUpFeedback && (
                    <div className="no-print" style={{ marginBottom: '12px', fontSize: '13px', fontWeight: 600, color: 'var(--primary)' }}>
                      {cashUpFeedback}
                    </div>
                  )}

                  <div className="no-print" style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => window.print()}
                    >
                      Print A5 Cash-Up Sheet
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={handleCloseDay}
                      disabled={cashUpSaving}
                    >
                      {cashUpSaving ? 'Saving...' : cashUpData.existingClose ? 'Overwrite Close Day' : 'Close Day'}
                    </button>
                  </div>

                  {/* Signature line for printed A5 sheet */}
                  <div style={{ marginTop: '28px', paddingTop: '16px', borderTop: '1px dashed var(--border-color)', display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--text-muted)' }}>
                    <span>Prepared by: ________________________</span>
                    <span>Owner signature: ________________________</span>
                  </div>
                </div>
              )
            })()}
          </div>
        )}
      </div>

      {/* UX-24: Drill-Down Modal */}
      {drilldown && (
        <Modal
          isOpen={true}
          title={drilldown.title}
          onClose={() => setDrilldown(null)}
          footer={
            <button type="button" className="btn btn-secondary" onClick={() => setDrilldown(null)}>
              Close
            </button>
          }
        >
          {drilldown.rows.length === 0 ? (
            <div style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>
              No underlying records for this metric.
            </div>
          ) : drilldown.type === 'invoices' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice No</th>
                  <th>Customer</th>
                  <th>Vehicle</th>
                  <th>Total</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {drilldown.rows.map((inv) => (
                  <tr key={inv.id}>
                    <td style={{ fontWeight: 700 }}>{inv.invoiceNo}</td>
                    <td>{inv.customerName}</td>
                    <td>{inv.registrationNo}</td>
                    <td style={{ fontWeight: 700 }}>Rs. {inv.total.toLocaleString()}</td>
                    <td><Badge status={inv.paymentStatus} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : drilldown.type === 'expenses' ? (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th>Description</th>
                  <th>Ref</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {drilldown.rows.map((exp) => (
                  <tr key={exp.id}>
                    <td style={{ fontWeight: 600 }}>{exp.category}</td>
                    <td>{exp.description}</td>
                    <td>{exp.referenceNo || '—'}</td>
                    <td style={{ fontWeight: 700, color: 'var(--danger)' }}>Rs. {exp.amount.toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Item Name</th>
                  <th>Stock</th>
                  <th>Min Level</th>
                </tr>
              </thead>
              <tbody>
                {drilldown.rows.map((item) => (
                  <tr key={item.id}>
                    <td style={{ fontFamily: 'monospace', fontWeight: 700 }}>{item.sku}</td>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td style={{ fontWeight: 700, color: 'var(--danger)' }}>{item.currentStock}</td>
                    <td>{item.minStock}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Modal>
      )}

      {/* Record Operating Expense Modal */}
      {isExpenseModalOpen && (
        <Modal
          isOpen={true}
          title="Record Workshop Operating Expense"
          onClose={() => setIsExpenseModalOpen(false)}
          footer={
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsExpenseModalOpen(false)}
                disabled={expenseSubmitting}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={handleAddExpense}
                disabled={expenseSubmitting}
              >
                {expenseSubmitting ? 'Saving...' : 'Record Expense'}
              </button>
            </>
          }
        >
          <form onSubmit={handleAddExpense}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Expense Date <span className="req">*</span></label>
                <input
                  type="date"
                  className="form-input"
                  value={expenseForm.expenseDate}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Category <span className="req">*</span></label>
                <select
                  className="form-select"
                  value={expenseForm.category}
                  onChange={(e) => setExpenseForm({ ...expenseForm, category: e.target.value })}
                >
                  {expenseCategories.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Expense Description <span className="req">*</span></label>
              <input
                type="text"
                className="form-input"
                value={expenseForm.description}
                onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                placeholder="e.g. Workshop electricity bill, Brake cleaner sprays, Delivery fee"
                required
                autoFocus
              />
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Amount (Rs.) <span className="req">*</span></label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="e.g. 4500"
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Receipt / Voucher Reference No.</label>
                <input
                  type="text"
                  className="form-input"
                  value={expenseForm.referenceNo}
                  onChange={(e) => setExpenseForm({ ...expenseForm, referenceNo: e.target.value })}
                  placeholder="e.g. VOUCH-102"
                />
              </div>
            </div>
          </form>
        </Modal>
      )}
    </div>
  )
}
