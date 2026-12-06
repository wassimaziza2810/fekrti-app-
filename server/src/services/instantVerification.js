// Instant identity verification for investors: Pro pays the fee on the card checkout, Pro+ gets it free.
// The upload's own field checks stand in for the admin's first look, and the admin can still reject afterwards.
// ponytail: no human review on this path; a real check would call the RNE / registry APIs.
import { ApiError } from '../middlewares/index.js'
import { moveUser } from './workflow.js'

export async function verifyNow(user, { transaction } = {}) {
  if (user.verificationStatus !== 'pending') throw new ApiError(409, 'INVALID_TRANSITION')
  await moveUser(user, 'verified', { actor: user, transaction })
  return user
}
