import api from './api'
import { SECTORS, GOVERNORATES, STAGES } from '../data/reference'
import { store, cached, orNull } from './store'
import { rankProjects } from './ranking'
import { pick } from './format'

// The API returns every project this user may see (public ones, plus their own, or all for the admin);
// filters and the ranking run here. ponytail: fine for hundreds of projects; move filters/ranking to SQL beyond that.
const allProjects = cached(() => api.get('/projects').then((r) => r.data.projects))
export const invalidateProjects = () => allProjects.clear()

function matches(p, { sector, q, place }) {
  if (sector && p.sector !== sector) return false
  if (place && p.governorate !== place) return false
  if (q) {
    const needle = q.trim().toLowerCase()
    const hay = [p.name, pick(p.tagline), pick(p.pitch), p.ownerName, ...Object.values(p.tagline || {})].join(' ').toLowerCase()
    if (!hay.includes(needle)) return false
  }
  return true
}
const active = (list, filters = {}) => list.filter((p) => p.status === 'approved' && matches(p, filters))

/** "data:<type>;base64,..." -> Blob (proof files are only held in memory before the upload). */
function blobFromDataUrl(dataUrl) {
  const [head, b64] = dataUrl.split(',')
  const type = head.slice(5, head.indexOf(';'))
  const bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0))
  return new Blob([bytes], { type })
}
const PROOF_EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'application/pdf': 'pdf' }

export const referenceData = { SECTORS, GOVERNORATES, STAGES }

/**
 * Project state machine (brief v3 §3.2): draft -> submitted -> in_review -> changes_requested -> submitted ... -> approved | rejected (+ unfunded).
 * statusGroup() folds it into the 3 columns the boards and admin tabs show.
 */
export const statusGroup = (status) => ({ approved: 'approved', rejected: 'rejected', unfunded: 'rejected', withdrawn: 'rejected' })[status] || 'in_review'
export const sectorById = (id) => SECTORS.find((s) => s.id === id)
export const governorateById = (id) => GOVERNORATES.find((g) => g.id === id)

export const projectService = {
  /** Ranked active projects (Top 10 / Top 50), optionally filtered. */
  getTop: (limit = 10, filters = {}) => allProjects().then((all) => rankProjects(active(all, filters), limit)),
  search: (filters = {}) => allProjects().then((all) => active(all, filters)),
  getById: (id) => api.get(`/projects/${encodeURIComponent(id)}`).then((r) => r.data.project, orNull),
  /** Owner sends a draft for review: free, the fixed launch fee is only due once the admin approves (§5). */
  submit: (id) => api.post(`/projects/${encodeURIComponent(id)}/submit`).then((r) => r.data.project),
  listAll: () => allProjects(),
  byOwner: (email) => allProjects().then((all) => all.filter((p) => p.ownerEmail && p.ownerEmail === email)),
  /** Projects in the owner's sectors from other owners first. */
  similarTo: (email, limit = 8) =>
    allProjects().then((all) => {
      const mySectors = new Set(all.filter((p) => p.ownerEmail === email).map((p) => p.sector))
      const others = all.filter((p) => p.ownerEmail !== email && p.status === 'approved')
      return [...others.filter((p) => mySectors.has(p.sector)), ...others.filter((p) => !mySectors.has(p.sector))].slice(0, limit)
    }),
  stats: () => api.get('/stats').then((r) => r.data),

  toggleLike: (id) => api.post(`/projects/${encodeURIComponent(id)}/like`).then((r) => (invalidateProjects(), r.data.liked)),

  favorites: () => allProjects().then((all) => ({ liked: all.filter((p) => p.liked), rated: all.filter((p) => p.myRating).sort((a, b) => b.myRating - a.myRating) })),

  /** Launch pad: company (RNE) + project; the project starts as pending. Identity files go separately (verificationService). */
  launch(draft) {
    const { name, tagline, pitch, problem, solution, useOfFunds, sector, governorate, stage, amountNeeded, rne, team, logoDataUrl, company } = draft
    return api
      .post('/projects', { name, tagline, pitch, problem, solution, useOfFunds, sector, governorate, stage, amountNeeded: Number(amountNeeded), rne, company, team: (team || []).filter((m) => m.name), logoDataUrl: logoDataUrl || null })
      .then((r) => (invalidateProjects(), r.data.project))
  },

  /** Rejected -> edit & resubmit: back to pending with the edited fields. */
  resubmit: (id, patch) => api.patch(`/projects/${encodeURIComponent(id)}`, patch).then(() => (invalidateProjects(), true)),

  /** Proof that the project exists (kind = photo | quote | invoice). dataUrl = image or PDF in memory. */
  addProof(projectId, { kind, name, dataUrl }) {
    const form = new FormData()
    form.append('kind', kind)
    const blob = blobFromDataUrl(dataUrl)
    form.append('proof', blob, name || `proof.${PROOF_EXT[blob.type] || 'bin'}`)
    return api.post(`/projects/${encodeURIComponent(projectId)}/proofs`, form).then((r) => (invalidateProjects(), r.data.proof))
  },
  removeProof: (projectId, proofId) =>
    api.delete(`/projects/${encodeURIComponent(projectId)}/proofs/${proofId}`).then(() => (invalidateProjects(), true)),

  /** Monthly revenue declaration with its supporting document (multipart). */
  declareRevenue(projectId, { month, revenue, document }) {
    const form = new FormData()
    form.append('month', month)
    form.append('revenue', String(revenue))
    if (document) form.append('document', document)
    return api.post(`/projects/${encodeURIComponent(projectId)}/revenue`, form).then((r) => (invalidateProjects(), r.data))
  },
  /** Revenue-share terms, past declarations and what each ticket still has to receive. */
  shareTerms: (projectId) => api.get(`/projects/${encodeURIComponent(projectId)}/share`).then((r) => r.data),

  // Launch pad autosave (per user, this browser only). Identity images are never saved.
  getDraft: () => store.user('launchDraft', null),
  saveDraft: (draft) => store.setUser('launchDraft', draft),
  clearDraft: () => store.removeUser('launchDraft'),

  report: (projectId, reason, details) => api.post(`/projects/${encodeURIComponent(projectId)}/report`, { reason, details }).then(() => true),
}
