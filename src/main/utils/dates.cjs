const pad = (n) => String(n).padStart(2, '0')

const localDateString = (d = new Date()) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

const todayLocal = () => localDateString(new Date())

const addDaysLocal = (isoDate, days) => {
  const d = new Date(`${isoDate}T00:00:00`) // local midnight, not UTC
  d.setDate(d.getDate() + days)
  return localDateString(d)
}

const addMonthsLocal = (isoDate, months) => {
  const d = new Date(`${isoDate}T00:00:00`)
  d.setMonth(d.getMonth() + months)
  return localDateString(d)
}

module.exports = { localDateString, todayLocal, addDaysLocal, addMonthsLocal }
