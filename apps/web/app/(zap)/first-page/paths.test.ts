import assert from 'node:assert/strict'
import { test } from 'node:test'
import { across, around, down } from './paths'

const phrase = { l: 20, t: 100, r: 120, b: 130 }

test('a band covers the full height or width of both ends', () => {
  const beside = { l: 300, t: 40, r: 500, b: 90 }
  assert.equal(across(phrase, beside, 200), 'M117 100H200C250 100 250 40 301 40V90C250 90 250 130 200 130H117Z')
  const below = { l: 0, t: 170, r: 90, b: 300 }
  assert.equal(down(phrase, below), 'M20 127V130C20 150 0 150 0 171H90C90 150 120 150 120 130V127Z')
})

test('a band that goes round stays outside the lines between, on either side', () => {
  const below = { l: 16, t: 300, r: 374, b: 340 }
  const numbers = (path: string) => [...path.matchAll(/[MHQ ]?(-?[\d.]+)/g)].map((m) => Number(m[1]))
  assert.equal(Math.max(...numbers(around(phrase, below, 'right'))), 384)
  assert.equal(Math.min(...numbers(around(phrase, below, 'left'))), 6)
  for (const side of ['left', 'right'] as const) assert.ok(around(phrase, below, side).includes(`V300H${side === 'left' ? 16 : 374}V130`))
})
