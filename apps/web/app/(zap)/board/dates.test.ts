import assert from 'node:assert/strict'
import { test } from 'node:test'
import { daysOf, initials, leadsOn } from './dates'

test('a month starts on a Monday and ends on a Sunday', () => {
  const december = daysOf(2026, 11)
  assert.deepEqual([december[0], december[1], december.at(-1), december.length], ['2026-11-30', '2026-12-01', '2027-01-03', 35])
  // February 2027 starts on a Monday and fills four weeks exactly.
  assert.equal(daysOf(2027, 1).length, 28)
  assert.equal(new Set(daysOf(2026, 2)).size, 42)
})

test('leads are found by any of their date fields, and by nothing else', () => {
  const object: any = { fields: [{ id: 'name', type: 'text' }, { id: 'demo', type: 'date' }, { id: 'start', type: 'date' }] }
  const records: any[] = [
    { id: 'a', data: { demo: '2026-12-20' } },
    { id: 'b', data: { start: '2026-12-20' } },
    { id: 'c', data: { name: '2026-12-20' } },
  ]
  assert.deepEqual(leadsOn(object, records, '2026-12-20').map((r) => r.id), ['a', 'b'])
})

test('a kind of lead has one or two letters', () => {
  assert.deepEqual(['Trial Leads', 'Members', 'Corporate Bulk Leads', 'छात्र', '2026'].map(initials), ['TL', 'M', 'CB', 'छ', '?'])
})
