const dbHelper = require('../../database/db.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')

const roundMoney = (val) => Math.round((Number(val) || 0) * 100) / 100

const record = ({
  invoiceId,
  amount,
  paymentMethod = 'Cash',
  referenceNo = '',
  notes = '',
  userId = null
} = {}) => {
  const rawAmount = typeof amount === 'number' ? amount : Number(String(amount ?? '').trim())
  const isBlankString = typeof amount === 'string' && amount.trim() === ''
  if (!invoiceId || amount === null || amount === undefined || isBlankString || !Number.isFinite(rawAmount) || rawAmount <= 0) {
    throw new Error('Valid invoice ID and positive payment amount are required.')
  }

  const payAmount = roundMoney(rawAmount)
  if (payAmount <= 0) {
    throw new Error('Valid invoice ID and positive payment amount are required.')
  }

  const method = typeof paymentMethod === 'string' && paymentMethod.trim() ? paymentMethod.trim() : 'Cash'
  const cleanRef = typeof referenceNo === 'string' && referenceNo.trim() ? referenceNo.trim() : null
  const cleanNotes = typeof notes === 'string' && notes.trim() ? notes.trim() : null

  return dbHelper.runTransaction(() => {
    const invoice = dbHelper.queryOne(
      'SELECT id, total, payment_status FROM invoices WHERE id = ?',
      [invoiceId]
    )
    if (!invoice) throw new Error('Invoice not found.')
    if (invoice.payment_status === 'void') {
      throw new Error('Cannot record a payment on a void invoice.')
    }

    const paidRow = dbHelper.queryOne(
      'SELECT COALESCE(SUM(amount), 0) AS paid FROM payments WHERE invoice_id = ?',
      [invoiceId]
    )
    const invoiceTotal = roundMoney(invoice.total)
    const existingPaid = roundMoney(paidRow ? paidRow.paid : 0)
    const outstanding = roundMoney(invoiceTotal - existingPaid)

    if (payAmount > outstanding + 0.005) {
      throw new Error(`Payment exceeds the outstanding balance of ${outstanding.toFixed(2)}.`)
    }

    // Record payment
    const res = dbHelper.runSql(
      `INSERT INTO payments (invoice_id, amount, payment_method, reference_no, notes, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        invoiceId,
        payAmount,
        method,
        cleanRef,
        cleanNotes,
        userId
      ]
    )

    // Recompute total paid & payment status
    const totalPaidRow = dbHelper.queryOne(
      'SELECT COALESCE(SUM(amount), 0) AS totalPaid FROM payments WHERE invoice_id = ?',
      [invoiceId]
    )
    const totalPaid = roundMoney(totalPaidRow ? totalPaidRow.totalPaid : 0)

    let newStatus = 'unpaid'
    if (totalPaid >= invoiceTotal - 0.005) {
      newStatus = 'paid'
    } else if (totalPaid > 0) {
      newStatus = 'partially_paid'
    }

    dbHelper.runSql(
      'UPDATE invoices SET payment_status = ? WHERE id = ?',
      [newStatus, invoiceId]
    )

    logAudit({
      userId,
      action: 'record_payment',
      entityType: 'invoice',
      entityId: invoiceId,
      details: { amount: payAmount, method }
    })

    return {
      paymentId: res.lastInsertRowid,
      invoiceId,
      amount: payAmount,
      totalPaid,
      balance: Math.max(0, roundMoney(invoiceTotal - totalPaid)),
      paymentStatus: newStatus
    }
  })
}

const listByInvoice = (invoiceId) => {
  return dbHelper.queryAll(
    `SELECT p.*, u.display_name AS recordedByName
     FROM payments p
     LEFT JOIN users u ON u.id = p.recorded_by
     WHERE p.invoice_id = ?
     ORDER BY p.payment_date DESC, p.id DESC`,
    [invoiceId]
  )
}

module.exports = {
  record,
  listByInvoice
}
