// Admin settings screen (§9 Réglages). Every change is append-only and needs a confirmation + an effective date.
import { ApiError } from '../middlewares/index.js'
import { BLOCKS, readSettings, saveSetting } from '../services/settings.js'

/** GET /admin/settings — the values in force, the future-dated ones and the whole history. */
export async function show(_req, res) {
  res.json(await readSettings())
}

/** PUT /admin/settings/:key { value, effectiveAt, note } — one block at a time. */
export async function update(req, res) {
  const { key } = req.params
  if (!BLOCKS.includes(key)) throw new ApiError(404, 'NOT_FOUND')
  const { value, effectiveAt = null, note = '' } = req.body
  if (effectiveAt && Number.isNaN(new Date(effectiveAt).getTime())) throw new ApiError(422, 'VALIDATION_ERROR', { effectiveAt: 'invalid' })
  const saved = await saveSetting({ key, value, effectiveAt, actorId: req.user.id, note })
  if (!saved.ok) throw new ApiError(422, 'VALIDATION_ERROR', saved.errors)
  res.json({ setting: { id: saved.setting.id, key, value: saved.setting.value, effectiveAt: saved.setting.effectiveAt } })
}
