import test from 'node:test'
import assert from 'node:assert/strict'
import { isValidRne, matriculeMatches, normalizeRne } from '../src/services/rneService.js'

test('accepts 7 digits plus a control letter', () => {
  assert.equal(isValidRne('0000120H'), true)
  assert.equal(isValidRne('1234567B'), true)
})

test('rejects the letters I, O and U, lowercase and sloppy lengths', () => {
  assert.equal(isValidRne('0000120I'), false)
  assert.equal(isValidRne('0000120O'), false)
  assert.equal(isValidRne('0000120U'), false)
  assert.equal(isValidRne('0000120'), false)
  assert.equal(isValidRne('00000120H'), false)
  assert.equal(isValidRne(''), false)
})

test('normalizeRne uppercases and drops separators', () => {
  assert.equal(normalizeRne(' 0000120-h '), '0000120H')
  assert.equal(normalizeRne(null), '')
})

test('matricule fiscal must start with the RNE, but may be empty', () => {
  assert.equal(matriculeMatches('', '0000120H'), true)
  assert.equal(matriculeMatches('0000120H/A/M/000', '0000120H'), true)
  assert.equal(matriculeMatches('0000120h/a/m/000', '0000120H'), true)
  assert.equal(matriculeMatches('9999999Z/A/M/000', '0000120H'), false)
})
