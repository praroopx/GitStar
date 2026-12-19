import assert from 'node:assert/strict'
import { test } from 'node:test'
import { contrast, palette } from './colours'

test('text can be read whatever colour the owner has', () => {
  const steps = ['00', '22', '44', '66', '77', '88', 'aa', 'cc', 'ee', 'ff']
  for (const r of steps)
    for (const g of steps)
      for (const b of steps)
        for (const style of ['calm', 'classic'] as const) {
          const colour = `#${r}${g}${b}`
          const c = palette(colour, style)
          const pairs = {
            'ink on paper': [c.ink, c.paper],
            'ink on tint': [c.ink, c.tint],
            'ink on white': [c.ink, '#ffffff'],
            'soft on paper': [c.soft, c.paper],
            'soft on tint': [c.soft, c.tint],
            'accent on paper': [c.accent, c.paper],
            'accent on tint': [c.accent, c.tint],
            'bad on paper': [c.bad, c.paper],
            'bad on tint': [c.bad, c.tint],
            'text on field': [c.onField, c.field],
            'white on button': ['#ffffff', c.button],
            'white on ink': ['#ffffff', c.ink],
            'soft on ink': [c.softOnInk, c.ink],
            'accent on ink': [c.accentOnInk, c.ink],
          } as const
          for (const [name, [text, back]] of Object.entries(pairs)) {
            const ratio = contrast(text, back)
            assert.ok(ratio >= 4.5, `${colour} ${style}: ${name} is ${ratio.toFixed(2)}`)
          }
          assert.ok(contrast(c.edge, c.tint) >= 3, `${colour}: input border`)
        }
})

test('a strong colour keeps its look and a light one is not touched', () => {
  assert.equal(palette('#1f6b4a', 'calm').field, '#1f6b4a')
  assert.equal(palette('#ffe98a', 'calm').field, '#ffe98a')
})
