// Two admin roles (Phase 3): principal and verifier. Pure mapping, checked on the server for every admin route.
//   principal: runs the platform (money, settings, insights, user accounts, Cercle approvals) and can also verify.
//   verifier:  checks identities, projects, proofs, ratings and reports. No money, no settings, no accounts.
export const ADMIN_ROLES = ['principal', 'verifier']
export const DEFAULT_ADMIN_ROLE = 'principal' // admins created before the roles existed stay principal

export const ADMIN_ACTIONS = {
  verify: ['principal', 'verifier'], // verification room, project decisions, proofs, files, ratings, reports
  readUsers: ['principal', 'verifier'], // list and open a user
  dashboard: ['principal', 'verifier'], // read-only counters
  money: ['principal'], // money, payments, releases, payouts, refunds, revenue declarations, Cercle approvals
  settings: ['principal'], // prices, caps, commissions, delays
  insights: ['principal'],
  users: ['principal'], // verify toggle from the user's page, password reset links
}

/** May an admin with this role do this action? An admin without a role (old rows) is principal. */
export const canAdmin = (adminRole, action) => (ADMIN_ACTIONS[action] || []).includes(adminRole || DEFAULT_ADMIN_ROLE)
