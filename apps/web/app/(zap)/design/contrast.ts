// Both take a colour the way getComputedStyle gives it: rgb(255, 183, 27) or rgba(24, 40, 66, 0.14).
const numbers = (colour: string) => colour.match(/[\d.]+/g)!.map(Number)

export const hex = (colour: string) =>
  `#${numbers(colour)
    .map((n, i) => Math.round(i === 3 ? n * 255 : n).toString(16).padStart(2, '0'))
    .join('')}`

const light = (colour: string) => {
  const [r, g, b] = numbers(colour).map((n) => (n / 255 <= 0.04045 ? n / 255 / 12.92 : ((n / 255 + 0.055) / 1.055) ** 2.4)) as [number, number, number]
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

// How well two solid colours can be told apart, from 1 to 21, as WCAG 2 counts it. Text needs `readable` or more.
export const readable = 4.5
export function contrast(a: string, b: string) {
  const [dark, bright] = [light(a), light(b)].sort((x, y) => x - y) as [number, number]
  return (bright + 0.05) / (dark + 0.05)
}
