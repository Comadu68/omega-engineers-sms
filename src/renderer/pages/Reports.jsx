import React, { useEffect, useState } from 'react'
import {
  BarChart3,
  ClipboardList,
  Receipt,
  Package,
  Wrench,
  Plus,
  X,
  FileSpreadsheet,
  Printer,
  AlertTriangle
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '../components/Badge'
import { Modal } from '../components/Modal'
import { useConfirm } from '../components/ConfirmProvider'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, KpiCard } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Alert } from '@/components/ui/alert'
import { FilterChip } from '@/components/ui/filter-chip'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
  const confirm = useConfirm()
  const todayStr = new Date().toISOString().slice(0, 10)
  const [activeTab, setActiveTab] = useState('daily')

  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [dailyData, setDailyData] = useState(null)
  const [dailyLoading, setDailyLoading] = useState(true)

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

  const [jobsReport, setJobsReport] = useState(null)
  const [salesReport, setSalesReport] = useState(null)
  const [inventoryReport, setInventoryReport] = useState(null)
  const [mechanicsReport, setMechanicsReport] = useState([])
  const [dateRange, setDateRange] = useState({ from: '', to: '' })
  const [reportError, setReportError] = useState('')
  const [reportLoading, setReportLoading] = useState(false)

  const applyDatePreset = (preset) => {
    const now = new Date()
    const endStr = now.toISOString().slice(0, 10)
    if (preset === 'all') {
      setDateRange({ from: '', to: '' })
      return
    }
    if (preset === 'today') {
      setDateRange({ from: endStr, to: endStr })
      return
    }
    if (preset === '7days') {
      const start = new Date(now)
      start.setDate(start.getDate() - 6)
      setDateRange({ from: start.toISOString().slice(0, 10), to: endStr })
      return
    }
    if (preset === 'month') {
      const startStr = `${endStr.slice(0, 7)}-01`
      setDateRange({ from: startStr, to: endStr })
      return
    }
    if (preset === '30days') {
      const start = new Date(now)
      start.setDate(start.getDate() - 29)
      setDateRange({ from: start.toISOString().slice(0, 10), to: endStr })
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

  useEffect(() => {
    if (activeTab === 'daily') {
      loadDailySummary()
    } else {
      loadOtherReports()
    }
  }, [activeTab, selectedDate, dateRange])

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
        ['Total Net Revenue', dailyData.totalRevenue],
        ['Parts FIFO COGS', dailyData.partsCogs],
        ['Gross Profit', dailyData.grossProfit],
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
      toast.success('Daily summary exported to CSV.')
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
      toast.success('Job cards report exported to CSV.')
      return
    }

    if (activeTab === 'sales' && salesReport) {
      const rows = [
        ['OMEGA ENGINEERS SERVICE STATION - SALES & REVENUE REPORT'],
        ['Date Filter', `${dateRange.from || 'All'} to ${dateRange.to || 'All'}`],
        ['Total Invoiced Sales (LKR)', salesReport.totalSales, 'Parts COGS (LKR)', salesReport.totalCogs, 'Gross Margin (LKR)', salesReport.grossProfit],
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
      toast.success('Sales report exported to CSV.')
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
      toast.success('Inventory valuation exported to CSV.')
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
      toast.success('Mechanic performance exported to CSV.')
    }
  }

  const handleExportPdfPrint = () => {
    window.print()
  }

  const handleAddExpense = async (e) => {
    e.preventDefault()
    const amt = parseFloat(expenseForm.amount)
    if (!expenseForm.description.trim() || isNaN(amt) || amt <= 0) {
      toast.error('Please provide a description and a valid positive amount.')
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
      toast.success('Operating expense recorded.')
      loadDailySummary()
    } catch (err) {
      toast.error(err.message || 'Failed to add expense.')
    } finally {
      setExpenseSubmitting(false)
    }
  }

  const handleDeleteExpense = async (id) => {
    const ok = await confirm({
      title: 'Delete Expense Entry',
      description: 'Are you sure you want to delete this operating expense entry?',
      confirmText: 'Delete Expense',
      variant: 'destructive'
    })
    if (!ok) return
    try {
      await window.omega.expenses.remove(id)
      toast.success('Expense entry deleted.')
      loadDailySummary()
    } catch (err) {
      toast.error(err.message || 'Failed to delete expense.')
    }
  }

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

        {days.map((d, idx) => {
          const groupX = padding + idx * groupWidth + groupWidth / 2
          const revHeight = ((d.revenue || 0) / maxVal) * (chartHeight - padding * 2)
          const costHeight = (((d.cogs || 0) + (d.expenses || 0)) / maxVal) * (chartHeight - padding * 2)
          const profitHeight = (Math.max(0, d.netProfit || 0) / maxVal) * (chartHeight - padding * 2)
          const isCurrent = d.date === selectedDate

          return (
            <g key={idx}>
              <rect
                x={groupX - barWidth * 1.5}
                y={chartHeight - padding - revHeight}
                width={barWidth * 0.9}
                height={Math.max(2, revHeight)}
                fill="#4361EE"
                rx="3"
              />
              <rect
                x={groupX - barWidth * 0.5}
                y={chartHeight - padding - costHeight}
                width={barWidth * 0.9}
                height={Math.max(2, costHeight)}
                fill="#E35757"
                rx="3"
              />
              <rect
                x={groupX + barWidth * 0.5}
                y={chartHeight - padding - profitHeight}
                width={barWidth * 0.9}
                height={Math.max(2, profitHeight)}
                fill="#2FB171"
                rx="3"
              />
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
    <div className="flex-1 overflow-y-auto px-8 pt-6 pb-10">
      {/* Top Report Tab Navigation & Export Buttons */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 no-print">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="border-0 bg-transparent p-0">
            <TabsTrigger value="daily" className="rounded-full border border-border px-3.5 py-1.5">
              <BarChart3 size={14} />
              <span>Daily Financial Summary</span>
            </TabsTrigger>
            <TabsTrigger value="jobs" className="rounded-full border border-border px-3.5 py-1.5">
              <ClipboardList size={14} />
              <span>Job Cards Report</span>
            </TabsTrigger>
            <TabsTrigger value="sales" className="rounded-full border border-border px-3.5 py-1.5">
              <Receipt size={14} />
              <span>Sales &amp; Revenue</span>
            </TabsTrigger>
            <TabsTrigger value="inventory" className="rounded-full border border-border px-3.5 py-1.5">
              <Package size={14} />
              <span>Inventory Valuation</span>
            </TabsTrigger>
            <TabsTrigger value="mechanics" className="rounded-full border border-border px-3.5 py-1.5">
              <Wrench size={14} />
              <span>Mechanic Performance</span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex items-center gap-2">
          <Button size="sm" variant="secondary" onClick={handleExportExcelCsv}>
            <FileSpreadsheet size={14} />
            <span>Export Excel (.CSV)</span>
          </Button>
          <Button size="sm" onClick={handleExportPdfPrint}>
            <Printer size={14} />
            <span>Export PDF / Print</span>
          </Button>
        </div>
      </div>

      {/* Date Filter & Quick Presets Toolbar */}
      <div className="mb-4.5 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-border bg-card px-4 py-2.5 no-print">
        {activeTab === 'daily' ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[12px] font-bold text-muted-foreground">REPORT DATE:</span>
            <Input
              type="date"
              className="h-8 w-auto text-[12px]"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
            />
            <Button size="sm" variant="secondary" onClick={() => setSelectedDate(todayStr)}>
              Today
            </Button>
          </div>
        ) : activeTab === 'inventory' ? (
          <div className="text-[12px] font-semibold text-muted-foreground">
            Current FIFO stock valuation across active warehouse batches (as of {todayStr})
          </div>
        ) : (
          <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[12px] font-bold text-muted-foreground">DATE RANGE:</span>
              <Input
                type="date"
                className="h-8 w-auto text-[12px]"
                value={dateRange.from}
                onChange={(e) => setDateRange({ ...dateRange, from: e.target.value })}
              />
              <span className="text-[12px] text-muted-foreground">to</span>
              <Input
                type="date"
                className="h-8 w-auto text-[12px]"
                value={dateRange.to}
                onChange={(e) => setDateRange({ ...dateRange, to: e.target.value })}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip onClick={() => applyDatePreset('today')}>Today</FilterChip>
              <FilterChip onClick={() => applyDatePreset('7days')}>Last 7 Days</FilterChip>
              <FilterChip onClick={() => applyDatePreset('month')}>This Month</FilterChip>
              <FilterChip onClick={() => applyDatePreset('30days')}>Last 30 Days</FilterChip>
              <FilterChip onClick={() => applyDatePreset('all')}>All Time</FilterChip>
            </div>
          </div>
        )}
      </div>

      {reportError && (
        <Alert variant="destructive" className="mb-4 flex items-center gap-2 font-semibold no-print">
          <AlertTriangle size={15} />
          <span>{reportError}</span>
        </Alert>
      )}

      {/* Printable Report Container */}
      <div className="print-target">
        <div className="print-only-header">
          <div className="text-[18px] font-extrabold">OMEGA ENGINEERS SERVICE STATION</div>
          <div className="mt-0.5 text-[13px] font-bold">
            {activeTab === 'daily' && `Daily Financial Summary Report (${selectedDate})`}
            {activeTab === 'jobs' && `Job Cards Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
            {activeTab === 'sales' && `Sales & Revenue Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
            {activeTab === 'inventory' && `Inventory FIFO Valuation Report (${todayStr})`}
            {activeTab === 'mechanics' && `Mechanic Performance Report (${dateRange.from || 'All'} to ${dateRange.to || 'All'})`}
          </div>
        </div>

        {/* DAILY SUMMARY TAB */}
        {activeTab === 'daily' && (
          <div>
            {dailyLoading || !dailyData ? (
              <div className="space-y-4">
                <div className="grid grid-cols-5 gap-4">
                  <Skeleton className="h-28 rounded-[14px]" />
                  <Skeleton className="h-28 rounded-[14px]" />
                  <Skeleton className="h-28 rounded-[14px]" />
                  <Skeleton className="h-28 rounded-[14px]" />
                  <Skeleton className="h-28 rounded-[14px]" />
                </div>
                <Skeleton className="h-64 rounded-[14px]" />
              </div>
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                  <KpiCard
                    label="Total Net Revenue"
                    value={`Rs. ${dailyData.totalRevenue.toLocaleString()}`}
                    valueClassName="text-primary"
                    subtext={
                      dailyData.totalDiscount > 0
                        ? `After Rs. ${dailyData.totalDiscount.toLocaleString()} discounts`
                        : 'Services + Parts Sales'
                    }
                    accent="primary"
                  />
                  <KpiCard
                    label="Parts FIFO COGS"
                    value={`Rs. ${dailyData.partsCogs.toLocaleString()}`}
                    valueClassName="text-warning-foreground"
                    subtext="Actual batch cost of sold parts"
                    accent="warning"
                  />
                  <KpiCard
                    label="Operating Expenses"
                    value={`Rs. ${dailyData.operatingExpenses.toLocaleString()}`}
                    valueClassName="text-danger"
                    subtext="Utilities, Labour, Consumables"
                    accent="danger"
                  />
                  <KpiCard
                    label="Net Profit"
                    value={`Rs. ${dailyData.netProfit.toLocaleString()}`}
                    valueClassName={dailyData.netProfit >= 0 ? 'text-success-foreground' : 'text-danger'}
                    subtext="Revenue - COGS - Expenses"
                    accent="success"
                  />
                  <KpiCard
                    label="Cash Collected"
                    value={`Rs. ${dailyData.cashCollected.toLocaleString()}`}
                    valueClassName="text-[#0284C7]"
                    subtext="Actual payments received"
                    accent="#0284C7"
                  />
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.4fr_1fr]">
                  <Card>
                    <CardHeader>
                      <div>
                        <CardTitle>7-Day Financial Performance Trend</CardTitle>
                        <div className="text-[12px] text-muted-foreground">
                          Comparison of Revenue, Cost/Expenses, and Net Profit
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="py-2">{renderTrendChart()}</div>
                      <div className="flex justify-center gap-5 border-t border-border-subtle pt-2.5 text-[11px] font-semibold">
                        <span className="flex items-center gap-1.5 text-[#4361EE]">
                          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#4361EE]" />
                          Revenue
                        </span>
                        <span className="flex items-center gap-1.5 text-[#E35757]">
                          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#E35757]" />
                          COGS + Expenses
                        </span>
                        <span className="flex items-center gap-1.5 text-[#2FB171]">
                          <span className="h-2.5 w-2.5 rounded-[2px] bg-[#2FB171]" />
                          Net Profit
                        </span>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle>Summary Breakdown ({dailyData.date})</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2.5 text-[13px]">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Service / Labour Revenue:</span>
                        <strong>Rs. {dailyData.serviceRevenue.toLocaleString()}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Parts Sales Revenue:</span>
                        <strong>Rs. {dailyData.partsRevenue.toLocaleString()}</strong>
                      </div>
                      {dailyData.totalDiscount > 0 && (
                        <div className="flex justify-between text-danger">
                          <span>Less: Invoice Discounts:</span>
                          <span>- Rs. {dailyData.totalDiscount.toLocaleString()}</span>
                        </div>
                      )}
                      <div className="flex justify-between border-t border-border py-1.5 font-bold text-primary">
                        <span>Total Net Revenue:</span>
                        <span>Rs. {dailyData.totalRevenue.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-warning-foreground">
                        <span>Less: Parts FIFO COGS:</span>
                        <span>- Rs. {dailyData.partsCogs.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between border-t border-border-subtle py-1.5 font-bold">
                        <span>Gross Profit:</span>
                        <span>Rs. {dailyData.grossProfit.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between text-danger">
                        <span>Less: Operating Expenses:</span>
                        <span>- Rs. {dailyData.operatingExpenses.toLocaleString()}</span>
                      </div>
                      <div
                        className={cn(
                          'flex justify-between border-t-2 border-border pt-2.5 text-[16px] font-extrabold',
                          dailyData.netProfit >= 0 ? 'text-success-foreground' : 'text-danger'
                        )}
                      >
                        <span>Net Operating Profit:</span>
                        <span>Rs. {dailyData.netProfit.toLocaleString()}</span>
                      </div>
                      <div className="mt-1.5 flex justify-between rounded-[6px] bg-[#F0F9FF] px-2.5 py-2 text-[12px] font-semibold text-[#0369A1]">
                        <span>Cash Collected (Payments):</span>
                        <strong>Rs. {dailyData.cashCollected.toLocaleString()}</strong>
                      </div>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1.3fr_1fr]">
                  <Card className="overflow-hidden">
                    <CardHeader>
                      <CardTitle>Invoices Issued on {dailyData.date}</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      {dailyData.dailyInvoices?.length === 0 ? (
                        <p className="m-0 px-5 py-6 text-[13px] text-muted-foreground">
                          No invoices issued on this date.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Invoice No</TableHead>
                                <TableHead>Customer</TableHead>
                                <TableHead>Vehicle</TableHead>
                                <TableHead>Total</TableHead>
                                <TableHead>Status</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {dailyData.dailyInvoices.map((inv) => (
                                <TableRow key={inv.id}>
                                  <TableCell className="font-bold">{inv.invoiceNo}</TableCell>
                                  <TableCell>{inv.customerName}</TableCell>
                                  <TableCell className="font-semibold">{inv.registrationNo}</TableCell>
                                  <TableCell className="font-bold">Rs. {inv.total.toLocaleString()}</TableCell>
                                  <TableCell><Badge status={inv.paymentStatus} /></TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </CardContent>
                  </Card>

                  <Card className="overflow-hidden">
                    <CardHeader>
                      <CardTitle>Operating Expenses Register</CardTitle>
                      <Button size="sm" className="no-print" onClick={() => setIsExpenseModalOpen(true)}>
                        <Plus size={13} />
                        <span>Record Expense</span>
                      </Button>
                    </CardHeader>
                    <CardContent className="p-0">
                      {dailyData.dailyExpenses?.length === 0 ? (
                        <p className="m-0 px-5 py-6 text-[13px] text-muted-foreground">
                          No operating expenses recorded for this date.
                        </p>
                      ) : (
                        <div className="overflow-x-auto">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead>Category</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead>Amount</TableHead>
                                <TableHead className="w-10 no-print" />
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {dailyData.dailyExpenses.map((exp) => (
                                <TableRow key={exp.id}>
                                  <TableCell className="text-[12px] font-semibold">{exp.category}</TableCell>
                                  <TableCell className="text-muted-foreground">{exp.description}</TableCell>
                                  <TableCell className="font-bold text-danger">
                                    Rs. {exp.amount.toLocaleString()}
                                  </TableCell>
                                  <TableCell className="no-print">
                                    <Button
                                      size="icon-sm"
                                      variant="destructive"
                                      className="h-6 w-6"
                                      onClick={() => handleDeleteExpense(exp.id)}
                                      title="Delete expense"
                                    >
                                      <X size={12} />
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                </div>
              </div>
            )}
          </div>
        )}

        {/* JOB CARDS REPORT TAB */}
        {activeTab === 'jobs' && (
          <div>
            {reportLoading || !jobsReport ? (
              <Skeleton className="h-64 w-full rounded-[14px]" />
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(160px,1fr))] gap-4">
                  <KpiCard label="Total Jobs" value={jobsReport.summary.total} accent="primary" />
                  <KpiCard label="Pending" value={jobsReport.summary.pending} accent="warning" />
                  <KpiCard label="In Progress" value={jobsReport.summary.inProgress} accent="info" />
                  <KpiCard label="Completed" value={jobsReport.summary.completed} accent="success" />
                  <KpiCard label="Cancelled" value={jobsReport.summary.cancelled} accent="danger" />
                </div>

                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Job ID</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Vehicle</TableHead>
                          <TableHead>Technician</TableHead>
                          <TableHead>Status</TableHead>
                          <TableHead>Billed Amount</TableHead>
                          <TableHead>Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {jobsReport.rows.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-bold">{r.jobNo}</TableCell>
                            <TableCell>{r.customerName}</TableCell>
                            <TableCell>{r.registrationNo}</TableCell>
                            <TableCell>{r.mechanicName || '—'}</TableCell>
                            <TableCell><Badge status={r.status} /></TableCell>
                            <TableCell className="font-bold">Rs. {r.billAmount ? r.billAmount.toLocaleString() : '0'}</TableCell>
                            <TableCell className="text-muted-foreground">{r.openedAt ? r.openedAt.slice(0, 10) : '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* SALES REPORT TAB */}
        {activeTab === 'sales' && (
          <div>
            {reportLoading || !salesReport ? (
              <Skeleton className="h-64 w-full rounded-[14px]" />
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                  <KpiCard label="Total Invoiced Sales" value={`Rs. ${salesReport.totalSales.toLocaleString()}`} accent="primary" />
                  <KpiCard label="Parts COGS" value={`Rs. ${salesReport.totalCogs.toLocaleString()}`} accent="warning" />
                  <KpiCard label="Gross Margin" value={`Rs. ${salesReport.grossProfit.toLocaleString()}`} accent="success" />
                  <KpiCard label="Invoices Count" value={salesReport.invoiceCount} accent="slate" />
                </div>

                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Invoice No</TableHead>
                          <TableHead>Customer</TableHead>
                          <TableHead>Vehicle</TableHead>
                          <TableHead>Subtotal</TableHead>
                          <TableHead>Discount</TableHead>
                          <TableHead>Grand Total</TableHead>
                          <TableHead>COGS</TableHead>
                          <TableHead>Payment Status</TableHead>
                          <TableHead>Date</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {salesReport.rows.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-bold">{r.invoiceNo}</TableCell>
                            <TableCell>{r.customerName}</TableCell>
                            <TableCell>{r.registrationNo}</TableCell>
                            <TableCell>Rs. {r.subtotal.toLocaleString()}</TableCell>
                            <TableCell className="text-danger">Rs. {r.discount.toLocaleString()}</TableCell>
                            <TableCell className="font-extrabold">Rs. {r.total.toLocaleString()}</TableCell>
                            <TableCell className="text-muted-foreground">Rs. {r.partsCogs.toLocaleString()}</TableCell>
                            <TableCell><Badge status={r.paymentStatus} /></TableCell>
                            <TableCell className="text-muted-foreground">{r.issuedAt ? r.issuedAt.slice(0, 10) : '—'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* INVENTORY REPORT TAB */}
        {activeTab === 'inventory' && (
          <div>
            {reportLoading || !inventoryReport ? (
              <Skeleton className="h-64 w-full rounded-[14px]" />
            ) : (
              <div className="space-y-6">
                <div className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4">
                  <KpiCard label="Catalog Items" value={inventoryReport.totalItems} accent="primary" />
                  <KpiCard label="Stock Valuation (Cost)" value={`Rs. ${Math.round(inventoryReport.totalValuation).toLocaleString()}`} accent="warning" />
                  <KpiCard label="Potential Sales Value" value={`Rs. ${Math.round(inventoryReport.totalPotential).toLocaleString()}`} accent="success" />
                  <KpiCard label="Low Stock Alerts" value={inventoryReport.lowStockCount} accent="danger" />
                </div>

                <Card className="overflow-hidden">
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>SKU</TableHead>
                          <TableHead>Item Name</TableHead>
                          <TableHead>Category</TableHead>
                          <TableHead>In Stock Qty</TableHead>
                          <TableHead>Selling Price</TableHead>
                          <TableHead>Valuation (at Cost)</TableHead>
                          <TableHead>Sales Value</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {inventoryReport.rows.map((r) => (
                          <TableRow key={r.id}>
                            <TableCell className="font-bold">{r.sku}</TableCell>
                            <TableCell className="font-semibold">{r.name}</TableCell>
                            <TableCell>{r.category}</TableCell>
                            <TableCell className={cn('font-bold', r.currentStock <= r.minStock ? 'text-danger' : 'text-foreground')}>
                              {r.currentStock}
                            </TableCell>
                            <TableCell>Rs. {r.sellingPrice.toLocaleString()}</TableCell>
                            <TableCell className="font-semibold">Rs. {Math.round(r.valuationAtCost).toLocaleString()}</TableCell>
                            <TableCell className="font-bold">Rs. {Math.round(r.potentialSalesValue).toLocaleString()}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </Card>
              </div>
            )}
          </div>
        )}

        {/* MECHANIC PERFORMANCE TAB */}
        {activeTab === 'mechanics' && (
          <div>
            {reportLoading ? (
              <Skeleton className="h-64 w-full rounded-[14px]" />
            ) : (
              <Card className="overflow-hidden">
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Technician Name</TableHead>
                        <TableHead>Specialty</TableHead>
                        <TableHead>Availability Status</TableHead>
                        <TableHead>Total Assigned Jobs</TableHead>
                        <TableHead>Completed Jobs</TableHead>
                        <TableHead>Active Jobs</TableHead>
                        <TableHead>Total Service Revenue Handled</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mechanicsReport.map((m) => (
                        <TableRow key={m.id}>
                          <TableCell className="font-bold">{m.name}</TableCell>
                          <TableCell>{m.specialty}</TableCell>
                          <TableCell><Badge status={m.availabilityStatus} /></TableCell>
                          <TableCell className="font-semibold">{m.totalAssignedJobs}</TableCell>
                          <TableCell className="font-bold text-success-foreground">{m.completedJobs}</TableCell>
                          <TableCell>{m.activeJobs}</TableCell>
                          <TableCell className="font-extrabold text-primary">
                            Rs. {m.totalRevenueHandled.toLocaleString()}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </Card>
            )}
          </div>
        )}
      </div>

      {/* Record Operating Expense Modal */}
      {isExpenseModalOpen && (
        <Modal
          isOpen={true}
          title="Record Workshop Operating Expense"
          onClose={() => setIsExpenseModalOpen(false)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setIsExpenseModalOpen(false)} disabled={expenseSubmitting}>
                Cancel
              </Button>
              <Button onClick={handleAddExpense} disabled={expenseSubmitting}>
                {expenseSubmitting ? 'Saving...' : 'Record Expense'}
              </Button>
            </>
          }
        >
          <form onSubmit={handleAddExpense} className="space-y-4">
            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Expense Date</Label>
                <Input
                  type="date"
                  value={expenseForm.expenseDate}
                  onChange={(e) => setExpenseForm({ ...expenseForm, expenseDate: e.target.value })}
                  required
                />
              </div>
              <div>
                <Label required>Category</Label>
                <Select
                  value={expenseForm.category}
                  onValueChange={(val) => setExpenseForm({ ...expenseForm, category: val })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {expenseCategories.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label required>Expense Description</Label>
              <Input
                type="text"
                value={expenseForm.description}
                onChange={(e) => setExpenseForm({ ...expenseForm, description: e.target.value })}
                placeholder="e.g. Workshop electricity bill, Brake cleaner sprays, Delivery fee"
                required
                autoFocus
              />
            </div>

            <div className="grid grid-cols-2 gap-3.5">
              <div>
                <Label required>Amount (Rs.)</Label>
                <Input
                  type="number"
                  step="any"
                  value={expenseForm.amount}
                  onChange={(e) => setExpenseForm({ ...expenseForm, amount: e.target.value })}
                  placeholder="e.g. 4500"
                  required
                />
              </div>
              <div>
                <Label>Receipt / Voucher Reference No.</Label>
                <Input
                  type="text"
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
