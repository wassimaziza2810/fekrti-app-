import api from './api'

// Admin settings (§9 Réglages): one block per change, each with its own effective date and history.
export const settingsService = {
  get: () => api.get('/admin/settings').then((r) => r.data),
  save: (key, value, effectiveAt, note) => api.put(`/admin/settings/${key}`, { value, effectiveAt, note }).then((r) => r.data.setting),
}