import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CrmObject, Field } from '../../../../api/src/blueprint'
import { factsOf, linkFor, short, text, withName } from './facts'
import { isFolded, readFolds, withFold, writeFolds } from './folds'

const field = (id: string, type: Field['type']): Field => ({ id, name: id, type, options: [] })
const ids = (fields: Field[]) => fields.map((f) => f.id)

test('a card shows the filled fields that help most, whatever their order', () => {
  const object = {
    fields: [field('name', 'text'), field('paid', 'checkbox'), field('signed', 'checkbox'), field('n', 'number'), field('due', 'date'), field('school', 'text'), field('mail', 'email'), field('phone', 'phone'), field('class', 'choice'), field('fee', 'money')],
  } as CrmObject
  const all = factsOf(object, { name: 'A', paid: true, signed: false, n: 0, due: '2026-12-10', school: 'S', mail: 'a@b', phone: '98', class: '9', fee: 5 })
  assert.deepEqual([ids(all.about), all.contact?.id, ids(all.labelled), ids(all.ticked)], [['class', 'school'], 'phone', ['fee', 'due'], ['paid']])
  const few = factsOf(object, { name: 'A', mail: 'a@b', n: 0 })
  assert.deepEqual([few.about, few.contact?.id, ids(few.labelled)], [[], 'mail', ['n']])
})

test('money, phone and email', () => {
  const fee = field('fee', 'money')
  assert.deepEqual([text(fee, 125000, []), text(fee, 99.5, []), text(fee, undefined, [])], ['₹1,25,000', '₹99.50', ''])
  assert.deepEqual(linkFor('phone', '+91 98220-41736'), 'tel:+919822041736')
  assert.equal(linkFor('phone', 'ask her brother'), undefined)
  assert.deepEqual(linkFor('email', 'a@b.in?bcc=x@y'), 'mailto:a@b.in%3Fbcc%3Dx@y')
  assert.equal(linkFor('text', '98220'), undefined)
})

test('short dates, and options that need their question', () => {
  const year = new Date().getFullYear()
  assert.deepEqual([short(field('d', 'date'), `${year}-12-10`, []), short(field('d', 'date'), '2001-12-10', [])], ['10 Dec', '10 Dec 2001'])
  assert.deepEqual([withName(field('Class', 'choice'), '8'), withName(field('Subject', 'choice'), 'गणित')], ['Class 8', 'गणित'])
})

test('stages fold when empty and many, unless the person chose', () => {
  const stages = Array.from({ length: 8 }, (_, i) => ({ id: `0000000${i}-aaaa` }))
  assert.deepEqual([isFolded({}, stages, 0, true), isFolded({}, stages, 1, true), isFolded({}, stages, 1, false), isFolded({}, stages.slice(0, 6), 1, true)], [false, true, false, false])
  const folds = readFolds(writeFolds(withFold(withFold({}, stages[1]!.id, false), stages[2]!.id, true)))
  assert.deepEqual([isFolded(folds, stages, 1, true), isFolded(folds, stages, 2, false)], [false, true])
  assert.deepEqual(readFolds('<script>'), {})
})
