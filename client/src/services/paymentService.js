import api from './api'

// Payments with the demo card checkout. The server computes every amount and applies the effect once.
export const paymentService = {
  /** Create the payment, then open the card checkout page. */
  async checkout(body) {
    const { data } = await api.post('/payments', body)
    window.location.assign(data.link)
    return data
  },
  payPlan: (plan) => paymentService.checkout({ purpose: 'plan', plan }),
  payProjectFee: (projectId) => paymentService.checkout({ purpose: 'projectFee', projectId }),
  /** Return page: current status of the payment + the refreshed user. Resolves to { payment, user }. */
  verify: (id) => api.get(`/payments/${id}/verify`).then((r) => r.data),
  /** Demo card: test numbers only (4242 4242 4242 4242…). Resolves to { payment, user }. */
  payWithCard: (id, card) => api.post(`/payments/${id}/pay`, card).then((r) => r.data),
  mine: () => api.get('/payments/mine').then((r) => r.data.payments),
  // admin
  list: (status) => api.get('/admin/payments', { params: { status: status || undefined } }).then((r) => r.data.payments),
  /** Settle the 50% refund: transfer reference, optional note and proof file (multipart). */
  markRefunded: (id, { note = '', reference = '', proof = null } = {}) => {
    const form = new FormData()
    if (note) form.append('note', note)
    if (reference) form.append('reference', reference)
    if (proof) form.append('proof', proof)
    return api.patch(`/admin/payments/${id}/refunded`, form).then(() => true)
  },
  /** Payout ledger (step 3): what the revenue share created and what still has to be paid. */
  payouts: (status) => api.get('/admin/payouts', { params: { status: status || undefined } }).then((r) => r.data),
  /** Mark a payout paid with its bank transfer reference and an optional proof of transfer. */
  settlePayout: (id, { reference, note = '', proof = null }) => {
    const form = new FormData()
    form.append('reference', reference)
    if (note) form.append('note', note)
    if (proof) form.append('proof', proof)
    return api.patch(`/admin/payouts/${id}/paid`, form).then((r) => r.data)
  },
  /** Open the private proof of transfer (admin only) in a new tab. */
  proofUrl: (kind, id) =>
    api.get(`/admin/${kind === 'payout' ? 'payouts' : 'payments'}/${id}/proof`, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data)),
  /** Receipt data for one payout or one payment (refund). kind = 'payout' | 'payment'. */
  receipt: (kind, id) => api.get(`/${kind === 'payout' ? 'payouts' : 'payments'}/${id}/receipt`).then((r) => r.data.receipt),
  /** What the investor received as a revenue share. Resolves to { payouts, total }. */
  myPayouts: () => api.get('/investors/me/payouts').then((r) => r.data),
  /** §9 Argent: reserved funds, releases waiting, refunds to settle, revenue by month, cards (2 first digits only). */
  money: () => api.get('/admin/money').then((r) => r.data),
  /** Admin approves one release stage ('first' or 'second') for a funded project. */
  approveRelease: (projectId, stage) => api.post(`/admin/money/releases/${encodeURIComponent(projectId)}`, { stage }).then((r) => r.data),
  /** Admin: monthly revenue declarations, flagged mismatches first. */
  declarations: () => api.get('/admin/revenue-declarations').then((r) => r.data),
  /** Admin: flag or clear a declaration ({ status: 'flagged' | 'cleared', note }). */
  flagDeclaration: (id, status, note = '') => api.patch(`/admin/revenue-declarations/${id}`, { status, note }).then((r) => r.data.declaration),
  /** Admin: open the private supporting document in a new tab (object URL, revoke when done). */
  declarationDocumentUrl: (id) => api.get(`/admin/revenue-declarations/${id}/document`, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data)),
  // investments (§8): the card is charged first, the money is held as "reserved"
  investments: () => api.get('/investments').then((r) => r.data.investments),
  /** Create the investment payment, then open the card checkout. Limits and the risk acceptance are checked server-side. */
  invest: async (projectId, amount) => {
    const { data } = await api.post('/investments', { projectId, amount, riskAccepted: true })
    window.location.assign(data.link)
    return data
  },
  retractInvestment: (id) => api.delete(`/investments/${id}`).then((r) => r.data.investment),
  disputeInvestment: (id, reason) => api.post(`/investments/${id}/dispute`, { reason }).then((r) => r.data.investment),
  cards: () => api.get('/me/cards').then((r) => r.data.cards),
  confirmInvestment: (id) => api.patch(`/investments/${id}/confirm`).then(() => true),
  // The Circle (Phase 3): status, join request, yearly contribution, admin decisions.
  cercle: () => api.get('/me/cercle').then((r) => r.data),
  requestCercle: () => api.post('/me/cercle/request').then((r) => r.data),
  payCercle: () => paymentService.checkout({ purpose: 'cercle' }),
  adminCercle: () => api.get('/admin/cercle').then((r) => r.data),
  decideCercle: (id, status) => api.patch(`/admin/cercle/${id}`, { status }).then((r) => r.data),
}

/** Millimes -> TND number (3 decimals). */
export const tnd = (millimes) => Number(millimes || 0) / 1000
