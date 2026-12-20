import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CrmRecord } from '../../../../api/src/blueprint'
import { merge } from './updates'

const lead = (id: string, stageId: string, data = {}): CrmRecord => ({ id, stageId, data })
const board = [lead('a', '1'), lead('b', '1')]

test('news changes, adds or removes one lead and leaves the others where they are', () => {
  assert.deepEqual(merge(board, { id: 'b', record: lead('b', '2') }), [lead('a', '1'), lead('b', '2')])
  assert.deepEqual(merge(board, { id: 'c', record: lead('c', '1') }), [lead('c', '1'), ...board])
  assert.deepEqual(merge(board, { id: 'a', record: null }), [lead('b', '1')])
})

test('news we already know changes nothing, so nothing is drawn again', () => {
  assert.equal(merge(board, { id: 'a', record: lead('a', '1') }), board)
  assert.equal(merge(board, { id: 'gone', record: null }), board)
})
