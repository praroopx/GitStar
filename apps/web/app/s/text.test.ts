import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fit, splitPrice } from './text'

test('a price at the start is split from its words', () => {
  assert.deepEqual(splitPrice('₹2,500 a month'), { amount: '₹2,500', rest: 'a month' })
  assert.deepEqual(splitPrice('₹2,500/month'), { amount: '₹2,500', rest: '/month' })
  assert.deepEqual(splitPrice('Rs. 400 – 600, cash'), { amount: 'Rs. 400 – 600', rest: ', cash' })
  assert.deepEqual(splitPrice('25,50 € pro Stunde'), { amount: '25,50 €', rest: 'pro Stunde' })
  assert.deepEqual(splitPrice('$1.5k'), { amount: '', rest: '$1.5k' })
  assert.deepEqual(splitPrice('MAX 12 people'), { amount: '', rest: 'MAX 12 people' })
  assert.deepEqual(splitPrice('Ask us. From ₹900'), { amount: '', rest: 'Ask us. From ₹900' })
})

test('the longest word is found, also where words have no spaces', () => {
  assert.equal(fit('Donaudampfschifffahrt am Rhein')['--word'], 21)
  assert.equal(fit('東京のパン屋さんへようこそ')['--word'], 4)
})
