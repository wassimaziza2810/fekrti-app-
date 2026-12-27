// Password reset link rules (Phase 4). Pure helpers, no database: the controller and the tests share them.
import crypto from 'node:crypto'

// A reset link works once, for one hour. No mail service: the admin hands the link to the user directly.
export const RESET_TTL_MINUTES = 60
const TTL_MS = RESET_TTL_MINUTES * 60 * 1000

/** The token is never stored in clear: only this SHA-256 hash goes into password_reset_tokens. */
export const hashToken = (token) => crypto.createHash('sha256').update(String(token)).digest('hex')

/** Expiry date of a link created at `now`. */
export const expiryFrom = (now = new Date()) => new Date(now.getTime() + TTL_MS)

/** State of a reset token row at a given time: 'valid' | 'used' | 'expired' | 'missing'. */
export function resetState(row, now = new Date()) {
  if (!row) return 'missing'
  if (row.usedAt) return 'used'
  if (new Date(row.expiresAt) <= now) return 'expired'
  return 'valid'
}

/** True when a session token was issued before the last password reset: the session must be refused. */
export function tokenIssuedBefore(iat, passwordChangedAt) {
  if (!iat || !passwordChangedAt) return false
  return Number(iat) < Math.floor(new Date(passwordChangedAt).getTime() / 1000)
}
