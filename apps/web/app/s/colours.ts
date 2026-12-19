import type { Site } from '../../../api/src/site'

function channels(hex: string) {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
}

function mix(from: string, to: string, amount: number) {
  const end = channels(to)
  return '#' + channels(from).map((c, i) => Math.round(c + (end[i]! - c) * amount).toString(16).padStart(2, '0')).join('')
}

function brightness(hex: string) {
  const [r, g, b] = channels(hex).map((c) => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// The WCAG contrast ratio, 1 to 21.
export function contrast(a: string, b: string) {
  const [dark, light] = [brightness(a), brightness(b)].sort((x, y) => x - y) as [number, number]
  return (light + 0.05) / (dark + 0.05)
}

// Moves a colour towards black or white, only as far as needed to be read on `on`.
function readable(colour: string, on: string, ratio = 4.5) {
  const end = contrast('#000000', on) > contrast('#ffffff', on) ? '#000000' : '#ffffff'
  let amount = 0
  while (contrast(mix(colour, end, amount), on) < ratio && amount < 1) amount = Math.min(1, amount + 0.02)
  return mix(colour, end, amount)
}

// Owners can pick any colour, so every colour that meets text is worked out from it.
export function palette(chosen: string, style: Site['style']) {
  const white = '#ffffff'
  // Far enough from white to be seen as a surface next to it.
  const seen = (hex: string) => Math.min(...channels(hex)) <= 228
  const colour = seen(chosen) ? chosen : mix(chosen, '#000000', 0.12)
  const paper = style === 'classic' ? mix(white, colour, 0.03) : white
  const ink = mix('#121212', colour, 0.08)
  let strength = 0.1
  while (!seen(mix(white, colour, strength)) && strength < 1) strength = Math.min(1, strength + 0.02)
  const tint = mix(white, colour, strength)
  // Strong colours carry white text, after a small darkening if needed. Light ones stay as they are and carry dark text.
  const strong = contrast(colour, white) >= 3
  const field = strong ? readable(colour, white) : colour
  return {
    paper,
    tint,
    ink,
    field,
    onField: strong ? white : contrast(ink, field) >= 4.5 ? ink : '#000000',
    button: strong ? field : ink,
    accent: readable(colour, tint),
    accentOnInk: readable(colour, ink),
    soft: readable(mix(ink, tint, 0.35), tint),
    softOnInk: mix(ink, white, 0.75),
    line: mix(paper, ink, 0.16),
    edge: readable(mix(ink, tint, 0.55), tint, 3),
    bad: readable('#b3261e', tint),
  }
}
