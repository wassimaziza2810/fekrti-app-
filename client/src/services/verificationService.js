import api from './api'

/** "data:<type>;base64,..." -> Blob (ID files are only ever held in memory before the upload). */
function blobFromDataUrl(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const type = head.slice(5, head.indexOf(';'))
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
  return new Blob([bytes], { type })
}
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' }

export const verificationService = {
  /** My ID review: { type, status, receivedAt, filesReceived } or null. Never the files themselves. */
  myIdentity: () => api.get('/me/identity').then((r) => r.data.identity),

  /** { status, identity, decision: { status, note, requestedChanges, at }, investor, companies, timeline: [{ action, at }] } */
  myVerification: () => api.get('/me/verification').then((r) => r.data),

  /** Investor: individual, or company with its details + RNE (same rules as owners). */
  updateInvestorProfile: (kind, company) => api.patch('/me/investor-profile', { kind, company }).then(() => true),

  /** Upload the ID to private storage (resolves to { identity, user }). files = { cinFront, cinBack } or { passport } as data URLs. */
  uploadIdentity({ type, documentNumber, fullNameOnId, birthDate, expiryDate, files }) {
    const form = new FormData()
    Object.entries({ type, documentNumber, fullNameOnId, birthDate, expiryDate }).forEach(([k, v]) => v && form.append(k, v))
    Object.entries(files).forEach(([slot, dataUrl]) => {
      const blob = blobFromDataUrl(dataUrl)
      form.append(slot, blob, `${slot}.${EXT[blob.type] || 'bin'}`)
    })
    return api.post('/me/identity', form).then((r) => r.data)
  },

  /** Pro+ investors: verify the ID on file right away, for free (Pro pays for it through the card checkout). */
  instantVerify: () => api.post('/me/verification/instant').then((r) => r.data),

  /** Live RNE check: true when the identifier is free (or already mine). Never says who owns it. */
  rneAvailable: (rne) => api.get('/companies/rne-available', { params: { rne } }).then((r) => r.data.available),
}
