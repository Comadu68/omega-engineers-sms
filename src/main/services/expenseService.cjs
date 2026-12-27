const dbHelper = require('../../database/db.cjs')
const { todayLocal } = require('../utils/dates.cjs')
const { logAudit } = require('../utils/auditUtils.cjs')
const { asOptionalTrimmedString } = require('../utils/coerce.cjs')

const EXPENSE_CATEGORIES = [
  'Wages / Labour',
  'Utilities (Electricity, Water)',
  'Workshop Consumables',
  'Transport & Delivery',
  'Workshop Rent',
  'Equipment Maintenance',
  'Office Supplies',
  'Miscellaneous'
]

const list = ({ dateFrom = null, dateTo = null, category = null } = {}) => {
  let sql = `
    SELECT e.id, e.expense_date AS expenseDate, e.category, e.description,
           e.amount, e.reference_no AS referenceNo, e.created_at AS createdAt,
           u.display_name AS recordedByName
    FROM expenses e
    LEFT JOIN users u ON u.id = e.recorded_by
  `
  const conditions = []
  const params = []

  if (category) {
    conditions.push('e.category = ?')
    params.push(category)
  }

  if (dateFrom && dateTo) {
    conditions.push('date(e.expense_date) BETWEEN ? AND ?')
    params.push(dateFrom, dateTo)
  } else if (dateFrom) {
    conditions.push('date(e.expense_date) >= ?')
    params.push(dateFrom)
  } else if (dateTo) {
    conditions.push('date(e.expense_date) <= ?')
    params.push(dateTo)
  }

  if (conditions.length > 0) {
    sql += ' WHERE ' + conditions.join(' AND ')
  }

  sql += ' ORDER BY e.expense_date DESC, e.id DESC'
  return dbHelper.queryAll(sql, params)
}

const create = ({
  expenseDate = null,
  category,
  description,
  amount,
  referenceNo = '',
  userId = null
} = {}) => {
  const cleanCategory = asOptionalTrimmedString(category) || ''
  const cleanDescription = asOptionalTrimmedString(description) || ''
  if (!cleanCategory || !cleanDescription) {
    throw new Error('Category and description are required.')
  }

  const expenseAmount =
    typeof amount === 'boolean' || amount === '' || amount === null || amount === undefined
      ? NaN
      : Number(amount)
  if (!Number.isFinite(expenseAmount) || expenseAmount <= 0) {
    throw new Error('A positive amount is required.')
  }

  const dateStr = asOptionalTrimmedString(expenseDate) || todayLocal()
  const cleanRef = asOptionalTrimmedString(referenceNo) || null

  return dbHelper.runTransaction(() => {
    const res = dbHelper.runSql(
      `INSERT INTO expenses (expense_date, category, description, amount, reference_no, recorded_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [dateStr, cleanCategory, cleanDescription, expenseAmount, cleanRef, userId || null]
    )

    logAudit({
      userId: userId || null,
      action: 'create_expense',
      entityType: 'expense',
      entityId: String(res.lastInsertRowid),
      details: { category: cleanCategory, amount: expenseAmount }
    })

    return dbHelper.queryOne(
      `SELECT e.*, u.display_name AS recordedByName
       FROM expenses e
       LEFT JOIN users u ON u.id = e.recorded_by
       WHERE e.id = ?`,
      [res.lastInsertRowid]
    )
  })
}

const remove = (id, { userId = null } = {}) => {
  return dbHelper.runTransaction(() => {
    const existing = dbHelper.queryOne(
      'SELECT id, category, amount FROM expenses WHERE id = ?',
      [id]
    )
    if (!existing) {
      throw new Error('Expense not found.')
    }

    dbHelper.runSql('DELETE FROM expenses WHERE id = ?', [id])

    logAudit({
      userId: userId || null,
      action: 'delete_expense',
      entityType: 'expense',
      entityId: String(id),
      details: { category: existing.category, amount: existing.amount }
    })

    return { success: true }
  })
}

const getCategories = () => EXPENSE_CATEGORIES

module.exports = {
  list,
  create,
  remove,
  getCategories
}
