// Admin dashboard helpers (§9): pure functions, no database access, so they are unit-tested directly.
// The commission is charged once per project at the first release (services/investmentPayments.js) and kept on
// the project row, so the month's commission is read from there instead of being recomputed ticket by ticket.

/** 'YYYY-MM' in UTC: the month the admin screen labels. */
export const monthKey = (date) => {
  const d = new Date(date)
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`
}

/** Commission taken this month: projects whose commission was charged inside `month`, at their stored amount. */
export function commissionThisMonth(projects, month, key = monthKey) {
  return (projects || [])
    .filter((p) => p.commissionChargedAt && key(p.commissionChargedAt) === month)
    .reduce((total, p) => total + (Number(p.commissionMillimes) || 0), 0)
}

/** A 50 % refunded fee only leaves half of it as revenue (§5). Anything else counts in full. */
export const revenueAmount = (payment) =>
  payment.status === 'partially_refunded' ? Math.round(Number(payment.amount || 0) / 2) : Number(payment.amount || 0)
