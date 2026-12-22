import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { isGuest } from './demo-note'

test('only an address that the API gives to guests is a guest', () => {
  const api = readFileSync(new URL('../../../../../api/src/auth.ts', import.meta.url), 'utf8')
  const guests = /GUESTS = '(.+)'/.exec(api)![1]
  assert.equal(isGuest({ name: 'Guest', email: `guest-1${guests}` }), true)
  assert.equal(isGuest({ name: 'Guest', email: 'guest@example.com' }), false)
  assert.equal(isGuest({ name: 'Guest' }), false)
})
