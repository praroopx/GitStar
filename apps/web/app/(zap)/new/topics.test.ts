import assert from 'node:assert/strict'
import { test } from 'node:test'
import { examples } from './examples'
import { mentions, topics } from './topics'

test('the full examples cover every topic, in words that are really in them', () => {
  for (const { text } of examples) for (const [i, said] of mentions(text).entries()) assert.ok(said && text.includes(said), `${topics[i]!.title}: ${said}`)
})

test('one short line covers little, and a sentence that was only started covers nothing', () => {
  assert.equal(mentions('I run a beauty salon with 3 stylists.').filter(Boolean).length, 0)
  for (const { start } of topics) assert.equal(mentions(`I sell flowers. ${start} `).filter(Boolean).length, 0)
  assert.equal(mentions(`${topics[4]!.start} a phone number`)[4], 'The form on the website should ask for a phone number')
})

test('a long sentence is cut at a whole word', () => {
  const [, , , prices] = mentions(`${'word '.repeat(40)}₹500 for ${'something '.repeat(30)}`)
  assert.match(prices!, /^₹500 for (?:something ?)+$/)
  assert.ok(prices!.length <= 60)
})
