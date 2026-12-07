// Honest ranking (ameliorations.md §4, §6): the paid plan never buys a place.
// score = 0.40 ratings + 0.25 project file + 0.20 traction + 0.15 activity, on 0..100.
export const MIN_RATINGS = 5
export const WEIGHTS = { ratings: 0.4, dossier: 0.25, traction: 0.2, activity: 0.15 }
export const DOSSIER_NEUTRAL = 60

const clamp = (n) => Math.max(0, Math.min(100, n))
const round1 = (n) => Math.round(n * 10) / 10

/**
 * @param {object} p ratingAvg, ratingCount, amountNeeded, amountRaised, confirmedCount, lastActivityAt, dossierScore
 * A project with fewer than MIN_RATINGS approved ratings is listed under "Nouveautés", not ranked.
 */
export function rankScore({ ratingAvg = 0, ratingCount = 0, amountNeeded = 0, amountRaised = 0, confirmedCount = 0, lastActivityAt = null, dossierScore = null }, now = Date.now()) {
  const ratings = clamp((ratingAvg / 5) * 100)
  const dossier = clamp(dossierScore == null ? DOSSIER_NEUTRAL : dossierScore)
  const funded = amountNeeded > 0 ? Math.min(1, amountRaised / amountNeeded) : 0
  const traction = clamp(funded * 70 + Math.min(1, confirmedCount / 10) * 30)
  const ageDays = lastActivityAt ? Math.max(0, (now - new Date(lastActivityAt).getTime()) / 86400000) : null
  const activity = ageDays == null ? 0 : clamp(100 * Math.exp(-ageDays / 60))
  const total = WEIGHTS.ratings * ratings + WEIGHTS.dossier * dossier + WEIGHTS.traction * traction + WEIGHTS.activity * activity
  return {
    score: round1(total),
    ranked: ratingCount >= MIN_RATINGS,
    parts: { ratings: round1(ratings), dossier: round1(dossier), traction: round1(traction), activity: round1(activity) },
  }
}
