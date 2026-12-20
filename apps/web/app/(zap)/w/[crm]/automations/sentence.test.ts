import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CrmObject } from '../../../../../../api/src/blueprint'
import { moment } from '../../../format'
import { sentence } from './sentence'

const object = { fields: [{ id: 'f', name: 'Teacher', type: 'person' }], stages: [{ id: 's', name: 'Follow Up' }] } as unknown as CrmObject
const say = (trigger: any, action: any) => Object.values(sentence({ trigger, action }, object, [{ id: 'u', name: 'Asha' }]))

test('a rule reads as a sentence', () => {
  assert.deepEqual(say({ type: 'created' }, { type: 'assign', fieldId: 'f', userId: 'u' }), ['a new lead comes in', 'give it to Asha, as Teacher'])
  assert.deepEqual(say({ type: 'moved', stageId: 's' }, { type: 'email', userId: 'gone' }), ['a lead moves to Follow Up', 'email someone who left'])
  assert.deepEqual(say({ type: 'quiet', days: 3, stageId: 's' }, { type: 'emailAssigned', fieldId: 'f' }), ['nobody changed a lead in Follow Up for 3 days', 'email the Teacher of the lead'])
  assert.deepEqual(say({ type: 'quiet', days: 1, stageId: null }, { type: 'call', url: 'https://hooks.example.com/x?key=secret' }), ['nobody changed a lead for 1 day', 'send it to hooks.example.com'])
})

test('a moment is Indian time, also over midnight and noon', () => {
  assert.deepEqual(['2026-12-20T15:45:35.021Z', '2026-12-31T18:30:00Z', '2026-12-20T06:30:00Z'].map(moment), ['20 Dec, 9:15 pm', '1 Jan, 12:00 am', '20 Dec, 12:00 pm'])
})
