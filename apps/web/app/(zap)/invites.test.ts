import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addresses } from './invites'

test('people paste addresses in many ways', () => {
  assert.deepEqual(addresses('asha@example.com'), ['asha@example.com'])
  assert.deepEqual(addresses(' asha@example.com, bala@example.com;\nnila@example.com '), ['asha@example.com', 'bala@example.com', 'nila@example.com'])
  assert.deepEqual(addresses('Asha Rao <asha@example.com>, "Bala K" <bala@example.com>'), ['asha@example.com', 'bala@example.com'])
  assert.deepEqual(addresses('Asha@Example.com asha@example.com'), ['asha@example.com'])
  assert.deepEqual(addresses(' ,\n '), [])
})

test('what is not an address stays, so the owner hears about it', () => {
  assert.deepEqual(addresses('asha@example.com, bala.example.com'), ['asha@example.com', 'bala.example.com'])
})
