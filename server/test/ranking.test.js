import { test } from 'node:test'
import assert from 'node:assert/strict'
import { rankScore, WEIGHTS, MIN_RATINGS } from '../src/services/ranking.js'

const now = new Date('2026-12-26T12:00:00Z').getTime()
const base = {
  ratingAvg: 4.2, ratingCount: 8, amountNeeded: 10000000, amountRaised: 6000000,
  confirmedCount: 5, lastActivityAt: new Date(now - 10 * 86400000), dossierScore: 72,
}

test('the paid plan never improves the ranking score', () => {
  const free = rankScore({ ...base, plan: 'free' }, now)
  const pro = rankScore({ ...base, plan: 'pro' }, now)
  const proPlus = rankScore({ ...base, plan: 'proPlus' }, now)
  assert.deepEqual(free, pro)
  assert.deepEqual(free, proPlus)
  // The function has no plan input: the same numbers always give the same score.
  assert.equal(rankScore(base, now).score, free.score)
})

test('the score is the weighted sum of the four honest criteria', () => {
  assert.equal(Math.round((WEIGHTS.ratings + WEIGHTS.dossier + WEIGHTS.traction + WEIGHTS.activity) * 100), 100)
  const out = rankScore(base, now)
  const expected = WEIGHTS.ratings * out.parts.ratings + WEIGHTS.dossier * out.parts.dossier + WEIGHTS.traction * out.parts.traction + WEIGHTS.activity * out.parts.activity
  assert.equal(out.score, Math.round(expected * 10) / 10)
})

test('a new project with few ratings is listed under new, not ranked', () => {
  assert.equal(MIN_RATINGS, 5)
  assert.equal(rankScore({ ...base, ratingCount: 4 }, now).ranked, false)
  assert.equal(rankScore({ ...base, ratingCount: 5 }, now).ranked, true)
})

test('a better project file and more ratings give a better score', () => {
  const low = rankScore({ ...base, ratingAvg: 3, ratingCount: 5, dossierScore: 40 }, now).score
  const high = rankScore({ ...base, ratingAvg: 4.8, ratingCount: 20, dossierScore: 90 }, now).score
  assert.ok(high > low)
})
