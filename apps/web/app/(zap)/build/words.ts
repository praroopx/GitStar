// Finds what the owner wrote that belongs to something we made. Only whole words that are really there count,
// so nothing is ever shown as the owner's words that is not.
export type Range = { start: number; end: number }
type Word = Range & { word: string }

const split = (text: string): Word[] =>
  [...text.matchAll(/[\p{L}\p{M}\p{N}]+/gu)].map((m) => ({ word: m[0].normalize('NFKC').toLowerCase(), start: m.index, end: m.index + m[0].length }))

// "student" and "students", "company" and "companies". Short words must be the same.
function same(a: string, b: string, longer = 3) {
  if (a === b) return true
  const [short, long] = a.length < b.length ? [a, b] : [b, a]
  return short.length >= 4 && long.length - short.length <= longer && long.startsWith(short.replace(/y$/, ''))
}

// The same words in the same order, whatever the capitals and commas.
export function find(text: string, phrase: string): Range | undefined {
  const [all, wanted] = [split(text), split(phrase)]
  if (wanted.map((w) => w.word).join('').length < 4) return undefined
  for (let i = 0; i + wanted.length <= all.length; i++) {
    if (wanted.every((w, j) => same(all[i + j]!.word, w.word))) return { start: all[i]!.start, end: all[i + wanted.length - 1]!.end }
  }
}

const everywhere = /^(?:leads?|customers?|clients?|people|enquir(?:y|ies)|inquir(?:y|ies)|requests?|the|and|for|with)$/

// Where the owner talks about a kind of lead: its name, or else a part of a sentence with every real word of the name.
// "School Workshop Leads" is found in "schools that want our teachers to take weekend workshops".
export function findAbout(text: string, name: string): Range | undefined {
  const exact = find(text, name)
  if (exact) return exact
  const wanted = split(name).filter(({ word }) => word.length >= 4 && !everywhere.test(word))
  if (!wanted.length) return undefined
  for (const { 0: part, index } of text.matchAll(/[^,.;:!?।\n]+/g)) {
    const words = split(part)
    if (part.length > 120 || !wanted.every((w) => words.some((x) => same(x.word, w.word, 6)))) continue
    // "and schools that want" starts at the school.
    const first = /^(?:and|or|aur)$/.test(words[0]!.word) ? words[1]! : words[0]!
    return { start: index + first.start, end: index + words.at(-1)!.end }
  }
}

export const quotes = (text: string) => [...text.matchAll(/"([^"]+)"/g)].map((m) => m[1]!)
