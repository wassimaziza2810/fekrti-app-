import api from './api'

// Admin Verification Room (brief v3 §4).
export const roomService = {
  list: (tab, q) => api.get('/admin/verifications', { params: { tab, q: q || undefined } }).then((r) => r.data.items),
  counts: () => api.get('/admin/verifications/counts').then((r) => r.data),
  userCase: (id) => api.get(`/admin/verifications/users/${id}`).then((r) => r.data),
  projectCase: (id) => api.get(`/admin/verifications/projects/${encodeURIComponent(id)}`).then((r) => r.data),
  decide: (kind, id, body) => api.post(`/admin/verifications/${kind === 'project' ? 'projects' : 'users'}/${encodeURIComponent(id)}/decision`, body).then((r) => r.data),
  /** §9 project-file grid: 0-25 per criterion, the server sums them into dossierScore (0-100). */
  setDossier: (id, scores) => api.patch(`/admin/verifications/projects/${encodeURIComponent(id)}/dossier`, scores).then((r) => r.data),
  setRneStatus: (companyId, rneStatus, rneNote) => api.patch(`/admin/companies/${companyId}/rne`, { rneStatus, rneNote }).then((r) => r.data.company),
  moderateRating: (id, status, reason) => api.patch(`/admin/ratings/${id}`, { status, reason }).then(() => true),
  setConflict: (id, status, note) => api.patch(`/admin/rne-conflicts/${id}`, { status, note }).then(() => true),
  /** ID file as an object URL (admin token required; nothing is cached). Revoke it when done. */
  fileUrl: (fileId) => api.get(`/admin/files/${fileId}`, { responseType: 'blob' }).then((r) => ({ url: URL.createObjectURL(r.data), type: r.data.type })),
  /** Proof that the project exists (private PDF or image, admin token required). Revoke the URL when done. */
  proofUrl: (proofId) => api.get(`/admin/proofs/${proofId}`, { responseType: 'blob' }).then((r) => ({ url: URL.createObjectURL(r.data), type: r.data.type })),
}
