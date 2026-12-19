// Scripts with marks above and below the line need more room, and break when letters are spaced.
export const isTall = (text: string) => /[\u0590-\u1cff\ua8e0-\ua8ff]/.test(text)

// Headings are sized by their longest word and their length, so they fill the space and still fit a phone.
export function fit(text: string) {
  // Thai, Khmer, Chinese, Japanese and Korean can break between any two letters.
  const words = text.split(/[\s\-‐\u0e00-\u0eff\u1780-\u17ff\u2e80-\ud7ff]+/)
  return { '--word': Math.max(4, ...words.map((w) => [...w].length)), '--root': Math.sqrt([...text].length).toFixed(2) }
}

// "₹2,500 a month" becomes "₹2,500" and "a month", so the amount can stand out.
export function splitPrice(text: string) {
  const number = String.raw`\d(?:[\d.,]*\d)?`
  const sign = String.raw`(?:\p{Sc}|Rs\.?|INR|USD|EUR|GBP)`
  const amount = text.match(new RegExp(String.raw`^(?:${sign}\s?${number}|${number}\s?\p{Sc})(?:\s?[-–]\s?${sign}?\s?${number}(?:\s?\p{Sc})?)?(?![\p{L}\d]|[.,]\d)`, 'u'))?.[0]
  return amount ? { amount, rest: text.slice(amount.length).trim() } : { amount: '', rest: text }
}
