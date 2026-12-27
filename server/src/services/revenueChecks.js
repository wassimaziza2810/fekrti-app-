// Pure rules for monthly revenue declarations: the admin must see a mismatch.
export const CHANGE_FLAG_PCT = 50

/**
 * Reason to flag a declaration, or null. Compares the month with the previous declared month:
 * a rise or a drop of 50 % or more is a mismatch the admin must check against the document.
 * A previous month at zero is not a base for a percentage, so it never flags.
 */
export function mismatchReason(prevRevenue, revenue) {
  if (prevRevenue === null || prevRevenue === undefined) return null
  const prev = Number(prevRevenue) || 0
  const cur = Number(revenue) || 0
  if (prev <= 0) return null
  const change = (Math.abs(cur - prev) / prev) * 100
  return change >= CHANGE_FLAG_PCT ? 'large_change' : null
}
