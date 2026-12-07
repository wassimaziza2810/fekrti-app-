/**
 * The ranking comes from the server (`project.score`, 0..100): ratings 40 %, project file 25 %, traction 20 %,
 * activity 15 % (ameliorations.md §6). Every screen sees the same order and the paid plan never buys a place (§4).
 * A project with fewer than 5 approved ratings is a "Nouveauté": listed after the ranked ones, with a badge.
 */
export const MIN_RATINGS = 5

export function ratingStats(ratings) {
  const count = [1, 2, 3, 4, 5].reduce((s, k) => s + (ratings[k] || 0), 0)
  const sum = [1, 2, 3, 4, 5].reduce((s, k) => s + k * (ratings[k] || 0), 0)
  return { count, average: count ? sum / count : 0 }
}

export const score = (p) => (typeof p.score === 'number' ? p.score : 0)

export function rankProjects(projects, limit = 50) {
  const sorted = [...projects].sort(
    (a, b) => Number(b.rankEligible !== false) - Number(a.rankEligible !== false) || score(b) - score(a) || new Date(b.createdAt) - new Date(a.createdAt),
  )
  return sorted.slice(0, limit).map((p, i) => ({ ...p, rank: i + 1, novelty: p.rankEligible === false }))
}
