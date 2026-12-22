import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { contrast, hex } from './contrast'
import { ices, mixed, type Paint, walls } from './paints'

test('contrast is the same as WCAG says, in both directions', () => {
  const [black, white, grey] = ['rgb(0, 0, 0)', 'rgb(255, 255, 255)', 'rgb(118, 118, 118)'] as const
  assert.equal(contrast(black, white), 21)
  assert.equal(contrast(white, white), 1)
  assert.equal(contrast(grey, white).toFixed(2), '4.54')
  assert.equal(contrast(white, grey), contrast(grey, white))
})

test('a colour as people write it', () => {
  assert.deepEqual([hex('rgb(255, 183, 27)'), hex('rgb(0, 10, 9)'), hex('rgba(24, 40, 66, 0.5)')], ['#ffb71b', '#000a09', '#18284280'])
})

const css = (file: string) => readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')
const missing = (file: string, start: string, shown: Paint[]) => {
  const all = css(file)
  const block = all.slice(all.indexOf(start), all.indexOf('\n}', all.indexOf(start)))
  const colours = new Map([...block.matchAll(/--([\w-]+): (?:light-dark\()?(#[0-9a-f]{6})/g)].map(([, name, value]) => [name!, value!]))
  const tokens = shown.map(({ token }) => token)
  const values = tokens.map((token) => colours.get(token))
  return {
    gone: tokens.filter((token) => !all.includes(`--${token}:`)),
    unseen: [...colours].filter(([, value]) => !values.includes(value)).map(([name]) => name),
  }
}

test('the page shows every colour there is, and none that is gone', () => {
  assert.deepEqual(missing('street.css', '.street {', [...walls, ...mixed]), { gone: [], unseen: [] })
  assert.deepEqual(missing('look.css', ':root {', ices), { gone: [], unseen: [] })
})
