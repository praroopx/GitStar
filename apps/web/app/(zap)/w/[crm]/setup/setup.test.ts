import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Blueprint } from '../../../../../../api/src/blueprint'
import { compare, type Row } from './compare'
import { fitInside } from './logo'
import { examples, story } from './words'

const items = (names: string[]) => names.map((name) => ({ id: name.toLowerCase(), name }))
const crm = (stages: string[], fields = ['Name', 'Phone']): Blueprint => ({
  objects: [{ id: 'o', name: 'Student', plural: 'Students', stages: items(stages), fields: items(fields).map((f) => ({ ...f, type: 'text' as const, options: [] })) }],
})
const say = (rows?: Row[]) => rows?.map((row) => ('more' in row ? `${row.more} more` : row.name + (row.mark ? ` (${row.mark})` : '')))

test('a picture has what changes and what is next to it', () => {
  const [kind, ...others] = compare(crm(['New', 'Demo', 'Call', 'Paid', 'Lost']), crm(['New', 'Demo', 'Wait', 'Call', 'Paid', 'Lost']), [])
  assert.equal(others.length, 0)
  assert.deepEqual(say(kind!.before!.stages), ['New', 'Demo', 'Call', '2 more'])
  assert.deepEqual(say(kind!.after!.stages), ['New', 'Demo', 'Wait (Added)', 'Call', '2 more'])
  assert.deepEqual(kind!.after!.fields, [])
})

test('removed, renamed and moved ones are marked', () => {
  const before = crm(['New', 'Demo', 'Call', 'Paid'])
  const gone = compare(before, crm(['New', 'Call', 'Paid']), [])[0]!
  assert.deepEqual([say(gone.before!.stages), say(gone.after!.stages)], [['New', 'Demo (Goes away)', 'Call', 'Paid'], ['New', 'Call', 'Paid']])
  const renamed = structuredClone(before)
  renamed.objects[0]!.stages[0]!.name = 'Fresh'
  assert.deepEqual(say(compare(before, renamed, [])[0]!.after!.stages), ['Fresh (Renamed)', 'Demo', '2 more'])
  const moved = compare(before, crm(['New', 'Call', 'Demo', 'Paid']), [{ type: 'moveStage', objectId: 'o', stageId: 'demo', after: 'call' }])[0]!
  assert.deepEqual(say(moved.after!.stages), ['New', 'Call', 'Demo (Moved)', 'Paid'])
})

test('a new list has no before, a removed one no after, and one that stays is left out', () => {
  const one = crm(['New'])
  const two: Blueprint = { objects: [...one.objects, { ...crm([], ['Name', 'A', 'B', 'C', 'D', 'E', 'F', 'G']).objects[0]!, id: 'p', plural: 'Suppliers' }] }
  assert.deepEqual(say(compare(one, two, [])[0]!.after!.fields), ['Name', 'A', 'B', 'C', 'D', 'E', '2 more'])
  assert.deepEqual(compare(one, two, []).map((k) => [k.id, !!k.before]), [['p', false]])
  assert.deepEqual(compare(two, one, []).map((k) => [k.id, !!k.after]), [['p', false]])
  assert.deepEqual(compare(one, one, []), [])
})

test('examples use the names of this CRM, and never something it already has', () => {
  assert.deepEqual(examples(crm(['New', 'Demo', 'Paid'])), ['In Students, add a field for birthday', 'Add a stage Waiting for an answer after Demo', 'Remove the Phone field'])
  assert.deepEqual(examples(crm([], ['Name', 'Birthday'])), ['In Students, add a field for address', 'Remove the Birthday field', 'Add a list for Suppliers'])
  assert.deepEqual(examples(crm(['Call again'], ['Name'])), ['In Students, add a field for birthday', 'Add a stage Waiting for an answer after Call again', 'Add a list for Suppliers'])
})

test('going back is told with the day, or as it was saved when that version is too old to be here', () => {
  const first = { version: 1, at: '2026-12-20T15:45:00Z', by: null, lines: ['Made from your description.'], restores: null }
  const back = { version: 3, at: '2026-12-21T15:45:00Z', by: 'Asha', lines: ['Went back to version 1.'], restores: 1 }
  assert.deepEqual(story(back, [back, first]), ['Went back to how it was on 20 Dec, 9:15 pm.'])
  assert.deepEqual(story(back, [back]), back.lines)
  assert.deepEqual(story(first, [first]), first.lines)
})

test('a logo gets small and keeps its shape, and a small one stays as it is', () => {
  assert.deepEqual(fitInside(4000, 1000), { width: 256, height: 64 })
  assert.deepEqual(fitInside(30, 9000), { width: 1, height: 256 })
  assert.deepEqual(fitInside(120, 40), { width: 120, height: 40 })
})
