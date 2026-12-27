import api from './api'

export const userService = {
  updateMe: (patch) => api.patch('/users/me', patch).then((r) => r.data.user),
}

export const adminService = {
  /** §9 dashboard counters: decisions waiting, overdue, reserved funds, the month's revenue, open reports. */
  dashboard: () => api.get('/admin/dashboard').then((r) => r.data),
  listUsers: (params) => api.get('/admin/users', { params }).then((r) => r.data.users),
  verifyUser: (id, isVerified = true) => api.patch(`/admin/users/${id}/verify`, { isVerified }).then((r) => r.data.user),
  /** One-time password reset link for a user: `{ url, expiresAt }` (no email is sent). */
  resetLink: (id) => api.post(`/admin/users/${id}/password-reset-link`).then((r) => r.data),
}
