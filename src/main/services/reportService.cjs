const dbHelper = require('../../database/db.cjs')
const { todayLocal, addDaysLocal } = require('../utils/dates.cjs')

let logAudit
try {
  ;({ logAudit } = require('../utils/auditLog.cjs'))
} catch (_) {
  logAudit = ({ userId = null, action, entityType = null, entityId = null, details = null }) => {
    dbHelper.runSql(
      `INSERT INTO audit_log (user_id, action, entity_type, entity_id, details_json)
       VALUES (?, ?, ?, ?, ?)`,
      [
        userId || null,
        action,
        entityType || null,
        entityId !== null && entityId !== undefined ? String(entityId) : null,
        details !== null && details !== undefined ? JSON.stringify(details) : null
      ]
    )
  }
}

const dailySummary = (selectedDate = null) => {
  const date = selectedDate || todayLocal()

  // 1. Service Revenue on date
  const serviceRevRow = dbHelper.queryOne(
    `SELECT COALESCE(SUM(ii.line_total), 0) AS serviceRevenue
     FROM invoice_items ii
     JOIN invoices inv ON inv.id = ii.invoice_id
     WHERE date(inv.issued_at) = ? AND ii.line_type = 'service' AND inv.payment_status != 'void'`,
    [date]
  )
  const serviceRevenue = serviceRevRow ? serviceRevRow.serviceRevenue : 0

  // 2. Parts Revenue on date
  const partsRevRow = dbHelper.queryOne(
    `SELECT COALESCE(SUM(ii.line_total), 0) AS partsRevenue,
            COALESCE(SUM(ii.unit_cost_snapshot * ii.qty), 0) AS partsCogs
     FROM invoice_items ii
     JOIN invoices inv ON inv.id = ii.invoice_id
     WHERE date(inv.issued_at) = ? AND ii.line_type = 'part' AND inv.payment_status != 'void'`,
    [date]
  )
  const partsRevenue = partsRevRow ? partsRevRow.partsRevenue : 0
  const partsCogs = partsRevRow ? partsRevRow.partsCogs : 0

  // 3. Total Revenue & Discounts
  const discountRow = dbHelper.queryOne(
    `SELECT COALESCE(SUM(discount), 0) AS totalDiscount
     FROM invoices
     WHERE date(issued_at) = ? AND payment_status != 'void'`,
    [date]
  )
  const totalDiscount = discountRow ? discountRow.totalDiscount : 0
  const totalRevenue = serviceRevenue + partsRevenue
  const netBilledRevenue = Math.max(0, totalRevenue - totalDiscount)

  // 4. Operating Expenses on date
  const expRow = dbHelper.queryOne(
    'SELECT COALESCE(SUM(amount), 0) AS totalExpenses FROM expenses WHERE date(expense_date) = ?',
    [date]
  )
  const operatingExpenses = expRow ? expRow.totalExpenses : 0

  // 5. Profit calculations (net of invoice discounts)
  const grossProfit = netBilledRevenue - partsCogs
  const netProfit = grossProfit - operatingExpenses

  // 6. Cash Collected on date
  const cashRow = dbHelper.queryOne(
    'SELECT COALESCE(SUM(amount), 0) AS cashCollected FROM payments WHERE date(payment_date) = ?',
    [date]
  )
  const cashCollected = cashRow ? cashRow.cashCollected : 0

  // 7. Recent 7-day trend chart comparison
  const trendDays = []
  for (let i = 6; i >= 0; i--) {
    const dayStr = addDaysLocal(date, -i)

    const revDay = dbHelper.queryOne(
      `SELECT COALESCE(SUM(total), 0) AS rev
       FROM invoices WHERE date(issued_at) = ? AND payment_status != 'void'`,
      [dayStr]
    )
    const cogsDay = dbHelper.queryOne(
      `SELECT COALESCE(SUM(ii.unit_cost_snapshot * ii.qty), 0) AS cogs
       FROM invoice_items ii
       JOIN invoices inv ON inv.id = ii.invoice_id
       WHERE date(inv.issued_at) = ? AND ii.line_type = 'part' AND inv.payment_status != 'void'`,
      [dayStr]
    )
    const expDay = dbHelper.queryOne(
      'SELECT COALESCE(SUM(amount), 0) AS exp FROM expenses WHERE date(expense_date) = ?',
      [dayStr]
    )

    const rev = revDay ? revDay.rev : 0
    const cogs = cogsDay ? cogsDay.cogs : 0
    const exp = expDay ? expDay.exp : 0
    const profit = rev - cogs - exp

    trendDays.push({
      date: dayStr,
      revenue: rev,
      cogs,
      expenses: exp,
      netProfit: profit
    })
  }

  // 8. Invoices list for the day
  const dailyInvoices = dbHelper.queryAll(
    `SELECT inv.id, inv.invoice_no AS invoiceNo, inv.total, inv.payment_status AS paymentStatus,
            c.full_name AS customerName, v.registration_no AS registrationNo, j.job_no AS jobNo
     FROM invoices inv
     JOIN customers c ON c.id = inv.customer_id
     JOIN vehicles v ON v.id = inv.vehicle_id
     JOIN job_cards j ON j.id = inv.job_card_id
     WHERE date(inv.issued_at) = ?
     ORDER BY inv.id DESC`,
    [date]
  )

  // 9. Expenses list for the day
  const dailyExpenses = dbHelper.queryAll(
    `SELECT id, category, description, amount, reference_no AS referenceNo
     FROM expenses WHERE date(expense_date) = ? ORDER BY id DESC`,
    [date]
  )

  return {
    date,
    serviceRevenue,
    partsRevenue,
    totalDiscount,
    netBilledRevenue,
    totalRevenue,
    partsCogs,
    grossProfit,
    operatingExpenses,
    netProfit,
    cashCollected,
    trendDays,
    dailyInvoices,
    dailyExpenses
  }
}

const jobCardsReport = ({ dateFrom = null, dateTo = null, mechanicId = null, status = null } = {}) => {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new Error('Start date (From) cannot be later than End date (To).')
  }

  let sql = `
    SELECT j.id, j.job_no AS jobNo, j.status, j.opened_at AS openedAt,
           j.completed_at AS completedAt, j.cancelled_at AS cancelledAt,
           c.full_name AS customerName, v.registration_no AS registrationNo,
           m.name AS mechanicName,
           COALESCE(inv.total, 0) AS billAmount
    FROM job_cards j
    JOIN customers c ON c.id = j.customer_id
    JOIN vehicles v ON v.id = j.vehicle_id
    LEFT JOIN job_assignments ja ON ja.job_card_id = j.id AND ja.unassigned_at IS NULL
    LEFT JOIN mechanics m ON m.id = ja.mechanic_id
    LEFT JOIN invoices inv ON inv.job_card_id = j.id AND inv.payment_status != 'void'
  `
  const conditions = []
  const params = []

  if (status) {
    conditions.push('j.status = ?')
    params.push(status)
  }
  if (mechanicId) {
    conditions.push('ja.mechanic_id = ?')
    params.push(mechanicId)
  }
  if (dateFrom && dateTo) {
    conditions.push('date(j.opened_at) BETWEEN date(?) AND date(?)')
    params.push(dateFrom, dateTo)
  } else if (dateFrom) {
    conditions.push('date(j.opened_at) >= date(?)')
    params.push(dateFrom)
  } else if (dateTo) {
    conditions.push('date(j.opened_at) <= date(?)')
    params.push(dateTo)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }

  sql += ' ORDER BY j.opened_at DESC'
  const rows = dbHelper.queryAll(sql, params)

  const summary = {
    total: rows.length,
    pending: rows.filter((r) => r.status === 'pending').length,
    inProgress: rows.filter((r) => r.status === 'in_progress').length,
    completed: rows.filter((r) => r.status === 'completed').length,
    cancelled: rows.filter((r) => r.status === 'cancelled').length,
    totalBilled: rows.reduce((acc, r) => acc + (r.billAmount || 0), 0)
  }

  return { summary, rows }
}

const salesReport = ({ dateFrom = null, dateTo = null } = {}) => {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new Error('Start date (From) cannot be later than End date (To).')
  }

  let sql = `
    SELECT inv.id, inv.invoice_no AS invoiceNo, inv.issued_at AS issuedAt,
           inv.subtotal, inv.discount, inv.total, inv.payment_status AS paymentStatus,
           c.full_name AS customerName, v.registration_no AS registrationNo,
           COALESCE((SELECT SUM(ii.unit_cost_snapshot * ii.qty) FROM invoice_items ii WHERE ii.invoice_id = inv.id AND ii.line_type = 'part'), 0) AS partsCogs
    FROM invoices inv
    JOIN customers c ON c.id = inv.customer_id
    JOIN vehicles v ON v.id = inv.vehicle_id
    WHERE inv.payment_status != 'void'
  `
  const params = []
  if (dateFrom && dateTo) {
    sql += ' AND date(inv.issued_at) BETWEEN date(?) AND date(?)'
    params.push(dateFrom, dateTo)
  } else if (dateFrom) {
    sql += ' AND date(inv.issued_at) >= date(?)'
    params.push(dateFrom)
  } else if (dateTo) {
    sql += ' AND date(inv.issued_at) <= date(?)'
    params.push(dateTo)
  }

  sql += ' ORDER BY inv.issued_at DESC'
  const rows = dbHelper.queryAll(sql, params)

  const totalSubtotal = rows.reduce((sum, r) => sum + (r.subtotal || 0), 0)
  const totalDiscount = rows.reduce((sum, r) => sum + (r.discount || 0), 0)
  const totalSales = rows.reduce((sum, r) => sum + r.total, 0)
  const totalCogs = rows.reduce((sum, r) => sum + r.partsCogs, 0)
  const grossProfit = totalSales - totalCogs

  return {
    totalSubtotal,
    totalDiscount,
    totalSales,
    totalCogs,
    grossProfit,
    invoiceCount: rows.length,
    rows
  }
}

const inventoryReport = () => {
  const sql = `
    SELECT i.id, i.sku, i.name, i.category, i.minimum_stock_level AS minStock,
           i.current_selling_price AS sellingPrice,
           COALESCE(SUM(b.remaining_qty), 0) AS currentStock,
           COALESCE(SUM(b.remaining_qty * b.unit_cost), 0) AS valuationAtCost,
           COALESCE(SUM(b.remaining_qty * i.current_selling_price), 0) AS potentialSalesValue
    FROM inventory_items i
    LEFT JOIN inventory_batches b ON b.inventory_item_id = i.id
    WHERE i.is_active = 1
    GROUP BY i.id
    ORDER BY i.name ASC
  `
  const rows = dbHelper.queryAll(sql)
  const totalValuation = rows.reduce((sum, r) => sum + r.valuationAtCost, 0)
  const totalPotential = rows.reduce((sum, r) => sum + r.potentialSalesValue, 0)
  const lowStockCount = rows.filter((r) => r.currentStock <= r.minStock).length

  return {
    totalItems: rows.length,
    totalValuation,
    totalPotential,
    lowStockCount,
    rows
  }
}

const mechanicPerformanceReport = ({ dateFrom = null, dateTo = null } = {}) => {
  if (dateFrom && dateTo && dateFrom > dateTo) {
    throw new Error('Start date (From) cannot be later than End date (To).')
  }

  let dateFilter = ''
  const params = []
  if (dateFrom && dateTo) {
    dateFilter = 'AND date(j.opened_at) BETWEEN date(?) AND date(?)'
    params.push(dateFrom, dateTo)
  } else if (dateFrom) {
    dateFilter = 'AND date(j.opened_at) >= date(?)'
    params.push(dateFrom)
  } else if (dateTo) {
    dateFilter = 'AND date(j.opened_at) <= date(?)'
    params.push(dateTo)
  }

  const sql = `
    SELECT m.id, m.name, m.specialty, m.availability_status AS availabilityStatus,
           COUNT(DISTINCT j.id) AS totalAssignedJobs,
           COUNT(DISTINCT CASE WHEN j.status = 'completed' THEN j.id END) AS completedJobs,
           COUNT(DISTINCT CASE WHEN j.status IN ('pending', 'in_progress') THEN j.id END) AS activeJobs,
           COALESCE(SUM(CASE WHEN j.status = 'completed' THEN inv.total END), 0) AS totalRevenueHandled
    FROM mechanics m
    LEFT JOIN (
      SELECT DISTINCT job_card_id, mechanic_id
      FROM job_assignments
      WHERE unassigned_at IS NULL
    ) ja ON ja.mechanic_id = m.id
    LEFT JOIN job_cards j ON j.id = ja.job_card_id AND j.status != 'cancelled' ${dateFilter}
    LEFT JOIN invoices inv ON inv.job_card_id = j.id AND inv.payment_status != 'void'
    WHERE m.is_active = 1
    GROUP BY m.id
    ORDER BY completedJobs DESC, m.name ASC
  `
  const rows = dbHelper.queryAll(sql, params)
  return rows
}

const dashboardKpis = ({ includeMoney = false } = {}) => {
  const today = todayLocal()
  const jobs = dbHelper.queryOne(
    `SELECT COUNT(*) AS total,
            SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending,
            SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) AS inProgress
     FROM job_cards WHERE date(opened_at) = ?`,
    [today]
  )
  const appointments = dbHelper.queryOne(
    "SELECT COUNT(*) AS count FROM appointments WHERE appointment_date = ? AND status != 'cancelled'",
    [today]
  )
  const lowStock = dbHelper.queryOne(
    `SELECT COUNT(*) AS count FROM (
       SELECT i.id FROM inventory_items i
       LEFT JOIN inventory_batches b ON b.inventory_item_id = i.id
       WHERE i.is_active = 1 GROUP BY i.id
       HAVING COALESCE(SUM(b.remaining_qty), 0) <= i.minimum_stock_level
     )`
  )
  const kpis = {
    jobs: {
      total: jobs?.total || 0,
      pending: jobs?.pending || 0,
      inProgress: jobs?.inProgress || 0
    },
    appointmentsToday: appointments ? appointments.count : 0,
    lowStockCount: lowStock ? lowStock.count : 0
  }
  if (includeMoney) {
    const day = dailySummary(today)
    kpis.revenueToday = day.netBilledRevenue
    const unpaidRow = dbHelper.queryOne(
      "SELECT COALESCE(SUM(total), 0) AS v FROM invoices WHERE payment_status != 'void' AND payment_status != 'paid'"
    )
    kpis.unpaidTotal = unpaidRow ? unpaidRow.v : 0
  }
  return kpis
}

const dailyClose = ({ date = null } = {}) => {
  const targetDate = date || todayLocal()

  // 1. Invoices issued (non-void)
  const issuedRow = dbHelper.queryOne(
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(total), 0) AS netBilled,
            COALESCE(SUM(discount), 0) AS discountsGiven
     FROM invoices
     WHERE date(issued_at) = ? AND payment_status != 'void'`,
    [targetDate]
  )

  // 2. Payments by method on targetDate
  const paymentRows = dbHelper.queryAll(
    `SELECT p.payment_method AS method, COALESCE(SUM(p.amount), 0) AS total
     FROM payments p
     JOIN invoices inv ON inv.id = p.invoice_id
     WHERE date(p.payment_date) = ? AND inv.payment_status != 'void'
     GROUP BY p.payment_method`,
    [targetDate]
  )
  const paymentsByMethod = {
    cash: 0,
    card: 0,
    bankTransfer: 0,
    cheque: 0,
    other: 0,
    total: 0
  }
  for (const row of paymentRows) {
    const m = String(row.method || '').toLowerCase()
    const amt = Number(row.total || 0)
    if (m.includes('cash')) {
      paymentsByMethod.cash += amt
    } else if (m.includes('card')) {
      paymentsByMethod.card += amt
    } else if (m.includes('bank') || m.includes('transfer')) {
      paymentsByMethod.bankTransfer += amt
    } else if (m.includes('cheque') || m.includes('check')) {
      paymentsByMethod.cheque += amt
    } else {
      paymentsByMethod.other += amt
    }
    paymentsByMethod.total += amt
  }

  // 3. Expenses on targetDate
  const expenseRow = dbHelper.queryOne(
    `SELECT COUNT(*) AS count, COALESCE(SUM(amount), 0) AS total
     FROM expenses
     WHERE date(expense_date) = ?`,
    [targetDate]
  )
  const expensesTotal = expenseRow ? Number(expenseRow.total || 0) : 0
  const expensesCount = expenseRow ? Number(expenseRow.count || 0) : 0

  // 4. Cash expected = cash payments minus expenses
  const cashExpected = paymentsByMethod.cash - expensesTotal

  // 5. Credit created (invoices issued today with outstanding balance)
  const creditRow = dbHelper.queryOne(
    `SELECT COUNT(*) AS count,
            COALESCE(SUM(balance), 0) AS total
     FROM (
       SELECT inv.id,
              MAX(0, inv.total - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = inv.id), 0)) AS balance
       FROM invoices inv
       WHERE date(inv.issued_at) = ? AND inv.payment_status != 'void'
     )
     WHERE balance > 0`,
    [targetDate]
  )

  // 6. Voids on targetDate
  const voidRow = dbHelper.queryOne(
    `SELECT COUNT(*) AS count, COALESCE(SUM(total), 0) AS total
     FROM invoices
     WHERE date(issued_at) = ? AND payment_status = 'void'`,
    [targetDate]
  )

  // 7. Existing close snapshot in app_settings
  const closeKey = `day_close_${targetDate}`
  const existingRow = dbHelper.queryOne('SELECT value FROM app_settings WHERE key = ?', [closeKey])
  let existingClose = null
  if (existingRow && existingRow.value) {
    try {
      existingClose = JSON.parse(existingRow.value)
    } catch (_) {
      existingClose = { raw: existingRow.value }
    }
  }

  return {
    date: targetDate,
    invoicesIssued: {
      count: issuedRow ? Number(issuedRow.count || 0) : 0,
      netBilled: issuedRow ? Number(issuedRow.netBilled || 0) : 0
    },
    discountsGiven: issuedRow ? Number(issuedRow.discountsGiven || 0) : 0,
    paymentsByMethod,
    expenses: {
      count: expensesCount,
      total: expensesTotal
    },
    cashExpected,
    creditCreated: {
      count: creditRow ? Number(creditRow.count || 0) : 0,
      total: creditRow ? Number(creditRow.total || 0) : 0
    },
    voids: {
      count: voidRow ? Number(voidRow.count || 0) : 0,
      total: voidRow ? Number(voidRow.total || 0) : 0
    },
    existingClose
  }
}

const saveDailyClose = ({ date = null, cashCounted, notes = '', userId = null, force = false } = {}) => {
  const targetDate = date || todayLocal()
  const counted = typeof cashCounted === 'boolean' || cashCounted === '' || cashCounted === null || cashCounted === undefined
    ? NaN
    : Number(cashCounted)
  if (!Number.isFinite(counted) || counted < 0) {
    throw new Error('Cash counted must be a valid non-negative number.')
  }

  const closeKey = `day_close_${targetDate}`

  return dbHelper.runTransaction(() => {
    const existing = dbHelper.queryOne('SELECT value FROM app_settings WHERE key = ?', [closeKey])
    if (existing && !force) {
      throw new Error(`Day close already recorded for ${targetDate}. Confirm to overwrite.`)
    }

    const report = dailyClose({ date: targetDate })
    const variance = Number((counted - report.cashExpected).toFixed(2))
    const snapshot = {
      date: targetDate,
      closedAt: new Date().toISOString(),
      closedBy: userId || null,
      cashExpected: report.cashExpected,
      cashCounted: counted,
      variance,
      notes: notes ? String(notes).trim() : '',
      invoicesIssued: report.invoicesIssued,
      discountsGiven: report.discountsGiven,
      paymentsByMethod: report.paymentsByMethod,
      expenses: report.expenses,
      creditCreated: report.creditCreated,
      voids: report.voids
    }

    dbHelper.runSql(
      'INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)',
      [closeKey, JSON.stringify(snapshot)]
    )

    logAudit({
      userId: userId || null,
      action: 'daily_cash_close',
      entityType: 'day_close',
      entityId: targetDate,
      details: {
        cashExpected: report.cashExpected,
        cashCounted: counted,
        variance,
        overwrotePrevious: Boolean(existing)
      }
    })

    return snapshot
  })
}

module.exports = {
  dailySummary,
  jobCardsReport,
  salesReport,
  inventoryReport,
  mechanicPerformanceReport,
  dashboardKpis,
  dailyClose,
  saveDailyClose
}
