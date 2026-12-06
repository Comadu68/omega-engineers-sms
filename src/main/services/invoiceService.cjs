const dbHelper = require('../../database/db.cjs')
const jobService = require('./jobService.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100

const formatLocalDate = (dateInput) => {
  const d = dateInput ? new Date(dateInput) : new Date()
  if (Number.isNaN(d.getTime())) {
    const now = new Date()
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const generateInvoiceNo = () => {
  const maxInv = dbHelper.queryOne('SELECT MAX(id) AS maxId FROM invoices')
  const nextNumber = maxInv && maxInv.maxId ? 1000 + maxInv.maxId + 1 : 1001
  return `INV-${nextNumber}`
}

const list = ({ status = null, search = '', dateFrom = null, dateTo = null } = {}) => {
  let sql = `
    SELECT inv.id, inv.invoice_no AS invoiceNo, inv.job_card_id AS jobCardId,
           inv.customer_id AS customerId, inv.vehicle_id AS vehicleId,
           inv.subtotal, inv.discount, inv.total,
           inv.payment_status AS paymentStatus, inv.issued_at AS issuedAt,
           c.full_name AS customerName, c.phone AS customerPhone,
           v.registration_no AS registrationNo, v.make AS vehicleMake, v.model AS vehicleModel,
           j.job_no AS jobNo,
           COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = inv.id), 0) AS amountPaid,
           (inv.total - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = inv.id), 0)) AS balance
    FROM invoices inv
    JOIN customers c ON c.id = inv.customer_id
    JOIN vehicles v ON v.id = inv.vehicle_id
    JOIN job_cards j ON j.id = inv.job_card_id
  `
  const conditions = []
  const params = []

  if (status) {
    conditions.push('inv.payment_status = ?')
    params.push(status)
  }

  if (dateFrom && dateTo) {
    conditions.push('date(inv.issued_at) BETWEEN ? AND ?')
    params.push(dateFrom, dateTo)
  } else if (dateFrom) {
    conditions.push('date(inv.issued_at) >= ?')
    params.push(dateFrom)
  } else if (dateTo) {
    conditions.push('date(inv.issued_at) <= ?')
    params.push(dateTo)
  }

  if (search && search.trim()) {
    conditions.push('(inv.invoice_no LIKE ? OR j.job_no LIKE ? OR c.full_name LIKE ? OR c.phone LIKE ? OR v.registration_no LIKE ?)')
    const term = `%${search.trim()}%`
    params.push(term, term, term, term, term)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }

  sql += ' ORDER BY inv.id DESC'
  return dbHelper.queryAll(sql, params)
}

const get = (id) => {
  const sql = `
    SELECT inv.id, inv.invoice_no AS invoiceNo, inv.job_card_id AS jobCardId,
           inv.customer_id AS customerId, inv.vehicle_id AS vehicleId,
           inv.subtotal, inv.discount, inv.total,
           inv.payment_status AS paymentStatus, inv.issued_at AS issuedAt,
           c.full_name AS customerName, c.phone AS customerPhone, c.email AS customerEmail, c.address AS customerAddress,
           v.registration_no AS registrationNo, v.make AS vehicleMake, v.model AS vehicleModel, v.mileage AS vehicleMileage,
           j.job_no AS jobNo, j.complaint AS jobComplaint, j.completed_at AS jobCompletedAt, j.odometer AS jobOdometer,
           m.name AS mechanicName,
           COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = inv.id), 0) AS amountPaid,
           (inv.total - COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.invoice_id = inv.id), 0)) AS balance
    FROM invoices inv
    JOIN customers c ON c.id = inv.customer_id
    JOIN vehicles v ON v.id = inv.vehicle_id
    JOIN job_cards j ON j.id = inv.job_card_id
    LEFT JOIN job_assignments ja ON ja.job_card_id = j.id AND ja.unassigned_at IS NULL
    LEFT JOIN mechanics m ON m.id = ja.mechanic_id
    WHERE inv.id = ?
  `
  const invoice = dbHelper.queryOne(sql, [id])
  if (!invoice) return null

  const items = dbHelper.queryAll(
    `SELECT id, line_type AS lineType, description, qty,
            unit_price AS unitPrice, unit_cost_snapshot AS unitCostSnapshot,
            line_total AS lineTotal
     FROM invoice_items
     WHERE invoice_id = ?
     ORDER BY id ASC`,
    [id]
  )

  const payments = dbHelper.queryAll(
    `SELECT id, amount, payment_method AS paymentMethod, payment_date AS paymentDate,
            reference_no AS referenceNo, notes
     FROM payments
     WHERE invoice_id = ?
     ORDER BY payment_date DESC, id DESC`,
    [id]
  )

  // Compute next service sticker information (6 months from issue / completion, in local date)
  const issuedDate = new Date(invoice.issuedAt || Date.now())
  const nextServiceDate = new Date(issuedDate)
  nextServiceDate.setMonth(nextServiceDate.getMonth() + 6)
  const nextServiceDateFormatted = formatLocalDate(nextServiceDate)
  const currentMileage = invoice.jobOdometer || invoice.vehicleMileage || 0
  const nextServiceMileage = currentMileage > 0 ? currentMileage + 5000 : null

  return {
    ...invoice,
    items,
    payments,
    sticker: {
      stationName: 'OMEGA ENGINEERS',
      headline: 'Next Service Due',
      registrationNo: invoice.registrationNo,
      vehicleModel: `${invoice.vehicleMake || ''} ${invoice.vehicleModel || ''}`.trim(),
      dateFormatted: nextServiceDateFormatted,
      mileageText: nextServiceMileage ? `${nextServiceMileage.toLocaleString()} km` : '—',
      note: 'Keep this sticker on windshield'
    }
  }
}

const getByJob = (jobId) => {
  const inv = dbHelper.queryOne('SELECT id FROM invoices WHERE job_card_id = ?', [jobId])
  return inv ? get(inv.id) : null
}

const generateFromJob = (jobId, options = {}) => {
  let discount = 0
  let userId = null
  if (typeof options === 'number' || typeof options === 'string') {
    discount = options
  } else if (options && typeof options === 'object') {
    discount = options.discount !== undefined ? options.discount : 0
    userId = options.userId || null
  }

  return dbHelper.runTransaction(() => {
    // Check if invoice already exists for this job
    const existing = dbHelper.queryOne('SELECT id FROM invoices WHERE job_card_id = ?', [jobId])
    if (existing) {
      return get(existing.id)
    }

    const job = jobService.get(jobId)
    if (!job) throw new Error('Job Card not found.')

    if (job.status === 'cancelled') {
      throw new Error('Cannot generate an invoice for a cancelled Job Card.')
    }
    if (job.status !== 'completed') {
      throw new Error('Complete the Job Card before generating an invoice.')
    }

    const tasks = dbHelper.queryAll(
      `SELECT id, description, service_charge AS serviceCharge
       FROM job_tasks
       WHERE job_card_id = ? AND status != 'cancelled'
       ORDER BY id ASC`,
      [jobId]
    )
    if (!tasks.length && (!job.parts || job.parts.length === 0)) {
      throw new Error('The Job Card has no billable tasks.')
    }

    const invoiceNo = generateInvoiceNo()

    // Calculate subtotal from billable tasks and parts
    let subtotal = 0
    const invoiceLineItems = []

    // 1. Billable service tasks (excludes cancelled tasks)
    for (const t of tasks) {
      const charge = parseFloat(t.serviceCharge) || 0
      subtotal += charge
      invoiceLineItems.push({
        lineType: 'service',
        description: t.description,
        qty: 1,
        unitPrice: charge,
        unitCostSnapshot: 0,
        lineTotal: charge,
        sourceJobTaskId: t.id,
        sourceJobPartId: null
      })
    }

    // 2. Parts used
    for (const p of job.parts) {
      const lineTot = roundMoney((parseFloat(p.qty) || 0) * (parseFloat(p.sellingPriceAtUse) || 0))
      subtotal += lineTot
      invoiceLineItems.push({
        lineType: 'part',
        description: `${p.itemName} (${p.itemSku}) [Batch: ${p.batchNo}]`,
        qty: parseFloat(p.qty),
        unitPrice: parseFloat(p.sellingPriceAtUse),
        unitCostSnapshot: parseFloat(p.unitCostAtUse),
        lineTotal: lineTot,
        sourceJobTaskId: null,
        sourceJobPartId: p.id
      })
    }

    const subtotalRounded = roundMoney(subtotal)
    const discountAmount = roundMoney(discount || 0)
    if (!Number.isFinite(Number(discount || 0)) || discountAmount < 0 || discountAmount > subtotalRounded) {
      throw new Error('Discount must be between 0 and the invoice subtotal.')
    }

    const total = roundMoney(Math.max(0, subtotalRounded - discountAmount))

    const invRes = dbHelper.runSql(
      `INSERT INTO invoices (invoice_no, job_card_id, customer_id, vehicle_id, subtotal, discount, total, payment_status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'unpaid', ?)`,
      [
        invoiceNo,
        jobId,
        job.customerId,
        job.vehicleId,
        subtotalRounded,
        discountAmount,
        total,
        userId
      ]
    )
    const invoiceId = invRes.lastInsertRowid

    // Insert line items
    for (const item of invoiceLineItems) {
      dbHelper.runSql(
        `INSERT INTO invoice_items (invoice_id, line_type, description, qty, unit_price, unit_cost_snapshot, line_total, source_job_task_id, source_job_part_id)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceId,
          item.lineType,
          item.description,
          item.qty,
          item.unitPrice,
          item.unitCostSnapshot,
          item.lineTotal,
          item.sourceJobTaskId,
          item.sourceJobPartId
        ]
      )
    }

    logAudit({
      userId,
      action: 'generate_invoice',
      entityType: 'invoice',
      entityId: invoiceId,
      details: { jobId, subtotal: subtotalRounded, discount: discountAmount }
    })

    return get(invoiceId)
  })
}

const voidInvoice = (id, { reason = '', userId = null } = {}) => {
  return dbHelper.runTransaction(() => {
    const inv = dbHelper.queryOne('SELECT id, invoice_no, payment_status FROM invoices WHERE id = ?', [id])
    if (!inv) throw new Error('Invoice not found.')
    if (inv.payment_status === 'void') throw new Error('This invoice is already void.')

    const paymentRow = dbHelper.queryOne('SELECT COUNT(*) AS c FROM payments WHERE invoice_id = ?', [id])
    if ((paymentRow?.c || 0) > 0) {
      throw new Error('Cannot void an invoice with recorded payments. Reverse the payments first.')
    }

    const why = typeof reason === 'string' ? reason.trim() : ''
    if (why.length < 5) {
      throw new Error('A void reason of at least 5 characters is required.')
    }

    dbHelper.runSql("UPDATE invoices SET payment_status = 'void' WHERE id = ?", [id])
    logAudit({
      userId,
      action: 'void_invoice',
      entityType: 'invoice',
      entityId: id,
      details: { invoiceNo: inv.invoice_no, reason: why }
    })

    return get(id)
  })
}

module.exports = {
  list,
  get,
  getByJob,
  generateFromJob,
  generate: generateFromJob,
  voidInvoice
}
