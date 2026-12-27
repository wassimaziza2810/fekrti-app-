// Settlements (roadmap step 3): proof of transfer files and receipt numbers.
// The proof is a bank document: it goes to the private bucket and is served to the admin only (audited).
import { ApiError } from '../middlewares/index.js'
import { sniff, stripMetadata } from './files.js'
import { storage } from './storage.js'

const PROOF_TYPES = ['png', 'jpg', 'webp', 'pdf']

/** Save an uploaded proof (multer memory file) and return its key, or null when there is no file. */
export async function saveProof(file) {
  if (!file) return null
  const ext = sniff(file.buffer)
  if (!PROOF_TYPES.includes(ext)) throw new ApiError(422, 'VALIDATION_ERROR', { proof: 'file' })
  return storage.put('private', stripMetadata(file.buffer, ext), ext)
}

/** Receipt number shown to the user: REC-2026-00042 / PAY-2026-00042. */
export const receiptNo = (prefix, id, at = new Date()) =>
  `${prefix}-${new Date(at).getFullYear()}-${String(id).padStart(5, '0')}`
