// Proof that the project exists (photos, quote or invoice). Files live in the private bucket and are served to the
// admin only, by GET /api/admin/proofs/:id (audited). Owners and investors never get a storage key.
import { ApiError } from '../middlewares/index.js'
import { sniff, stripMetadata } from './files.js'
import { storage } from './storage.js'

export const PROOF_KINDS = ['photo', 'quote', 'invoice']
export const PROOF_TYPES = ['png', 'jpg', 'webp', 'pdf'] // JPEG, PNG, WebP or PDF only, checked by content
export const MAX_PROOFS = 3

/** What a non-admin may see about a proof: its kind, its name and its date. Never the key. */
export const proofView = (p) => ({ id: p.id, kind: p.kind, name: p.name, createdAt: p.createdAt })

/** Clean the uploaded file name for display; falls back to "<kind>.<ext>". */
export function proofName(originalName, kind, ext) {
  const clean = String(originalName || '').replace(/[^\w.\- ()]/g, '').trim().slice(0, 120)
  return clean || `${kind}.${ext}`
}

/** Save an uploaded proof (multer memory file) to the private bucket. Returns { key, name }. */
export async function saveProjectProofFile(file, kind) {
  if (!file) throw new ApiError(422, 'PROOF_REQUIRED', { proof: 'required' })
  const ext = sniff(file.buffer)
  if (!PROOF_TYPES.includes(ext)) throw new ApiError(422, 'VALIDATION_ERROR', { proof: 'file' })
  const key = await storage.put('private', stripMetadata(file.buffer, ext), ext)
  return { key, name: proofName(file.originalname, kind, ext) }
}

export const removeProjectProofFile = async (key) => {
  if (key) await storage.remove('private', key)
}
