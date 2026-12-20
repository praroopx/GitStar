import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { CrmRecord } from '../../../../api/src/blueprint'
import { keepFresh, merge } from './updates'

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

// Answers are given by hand, so they can arrive in any order.
function loader(retry = 0) {
  const asked: ((list: CrmRecord[] | undefined) => void)[] = []
  const shown: CrmRecord[][] = []
  const fresh = keepFresh(() => new Promise((answer) => asked.push(answer)), (list) => shown.push(list), retry)
  const settle = () => new Promise((resolve) => setTimeout(resolve, 5))
  return { asked, shown, settle, ...fresh }
}

test('news that arrives while the list loads is not lost', async () => {
  const { asked, shown, settle, load, hear } = loader()
  load()
  hear({ id: 'a', object: 'o', record: lead('a', '9') })
  asked[0]!(board)
  await settle()
  assert.deepEqual(shown, [[lead('a', '9'), lead('b', '1')]])
})

test('when two loads overlap, the older answer never wins', async () => {
  const { asked, shown, settle, load } = loader()
  load()
  load()
  asked[1]!([lead('a', '2')])
  await settle()
  asked[0]!([lead('a', '1')])
  await settle()
  assert.deepEqual(shown, [[lead('a', '2')]])
})

test('a list that can not be loaded is asked for again, until the page is left', async () => {
  const { asked, shown, settle, load, stop } = loader()
  load()
  asked[0]!(undefined)
  await settle()
  assert.equal(asked.length, 2)
  assert.deepEqual(shown, [])
  stop()
  asked[1]!(board)
  await settle()
  assert.deepEqual([asked.length, shown], [2, []])
})
