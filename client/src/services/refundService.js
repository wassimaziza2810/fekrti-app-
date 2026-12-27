import api from './api'

// Refund demands (owner and investor): the amount is fixed by the server, the user only writes why.
export const refundService = {
  /** Amount already paid (read-only), the user's own details and any open request. */
  summary: () => api.get('/refund-requests/summary').then((r) => r.data),
  /** Send a demand with a reason. The amount is never sent by the client. */
  ask: (reason) => api.post('/refund-requests', { reason }).then((r) => r.data.request),
  mine: () => api.get('/refund-requests/mine').then((r) => r.data.requests),
  // admin
  list: (status) => api.get('/admin/refund-requests', { params: { status: status || undefined } }).then((r) => r.data),
  decide: (id, status, note = '') => api.patch(`/admin/refund-requests/${id}`, { status, note }).then((r) => r.data.request),
  /** Pay an approved request: bank reference, optional note and proof file (multipart). */
  settle: (id, { reference, note = '', proof = null }) => {
    const form = new FormData()
    form.append('reference', reference)
    if (note) form.append('note', note)
    if (proof) form.append('proof', proof)
    return api.patch(`/admin/refund-requests/${id}/paid`, form).then((r) => r.data.request)
  },
}
