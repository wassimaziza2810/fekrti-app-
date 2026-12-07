import api from './api'
import { cached, orNull } from './store'
import { invalidateProjects } from './projectService'

// Interests of the logged-in user: an owner gets the ones on their projects, an investor their own.
const myInterests = cached(() => api.get('/interests').then((r) => r.data.interests))

export const interestService = {
  forOwner: () => myInterests(),

  /** Every interest of the logged-in user in one call, for lists that show many cards. */
  all: () => myInterests(),

  /** Investor: status of their interest in a project ('none' | 'pending' | 'accepted' | 'declined'). */
  statusFor: (projectId) => myInterests().then((list) => list.find((i) => i.projectId === projectId)?.status || 'none'),

  express: (projectId, message = '') => api.post('/interests', { projectId, message }).then((r) => (myInterests.clear(), r.data.interest)),

  /** Accept unlocks the documents and opens a conversation; decline sends a polite notification. */
  respond: (interest, accept) => api.patch(`/interests/${interest.id}`, { accept }).then((r) => (myInterests.clear(), invalidateProjects(), r.data)),

  /** Message room unlocks when the user has at least one accepted interest. */
  hasAccepted: () => myInterests().then((list) => list.some((i) => i.status === 'accepted')),
}

export const messageService = {
  list: () => api.get('/conversations').then((r) => r.data.conversations),
  /** Opening a conversation marks it read. */
  get: (id) => api.get(`/conversations/${id}`).then((r) => r.data.conversation, orNull),
  // ponytail: no real-time; the other side sees a new message on its next read. Swap for websockets later.
  send: (id, text) => api.post(`/conversations/${id}/messages`, { text }).then((r) => r.data.message),
}
