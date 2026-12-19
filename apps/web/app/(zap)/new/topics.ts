export type Topic = { title: string; help: string; start: string; signs: RegExp }

// What a good description tells. `signs` are common words in English, Hindi in English letters, and Hindi.
// shortcut: looks for words, not meaning. It only ticks things off and never stops anyone, so a miss does no harm.
export const topics: Topic[] = [
  {
    title: 'Who asks, and how they find you',
    help: 'Parents on WhatsApp? Friends of customers?',
    start: 'People usually find us by',
    signs: /\b(?:find us|found us|whats ?app|instagram|facebook|google|walk ins?|word of mouth|referr\w+|dekh ke|dost ke|bolne pe)\b|व्हाट्सऐप|इंस्टाग्राम|ग्राहक/iu,
  },
  {
    title: 'What happens next',
    help: 'From the first message to yes, no, or “I will think”.',
    start: 'When someone asks, we first',
    signs: /\b(?:call(?:s|ed)? (?:them )?back|after (?:the|that|a)|then (?:we|they|one|pay)|follow(?:s|ed)? up|trial ke baad|ke baad|uske baad|sochenge|will think|negotiate|free (?:trial|demo)|demo class)\b|के बाद|फिर/iu,
  },
  {
    title: 'Different kinds of leads',
    help: 'Does anyone get other steps, prices or people to talk to?',
    start: 'Some people are handled differently:',
    signs: /\b(?:(?:types|kinds|sorts) of|(?:very|handled) different(?:ly)?|we also (?:run|sell|do|take|offer|have)|bulk|wholesale|alag hai|alag se|corporate|companies)\b|अलग/iu,
  },
  {
    title: 'Prices and timings',
    help: 'Only what you want visitors to read on the website.',
    start: 'Our prices and opening hours are',
    signs: /(?:₹|\brs\.? ?)\d|\d[\d,]* ?(?:rupees|rupaye|rs|per month|a month|mahina)\b|\b\d{1,2}(?:[:.]\d\d)? ?(?:am|pm)\b|\b(?:subah|shaam) \d|रुपये|बजे/iu,
  },
  {
    title: 'What each form should ask',
    help: 'Name and phone, and what else? A form for each kind of lead?',
    start: 'The form on the website should ask for',
    signs: /\bforms?\b|\b(?:give|ask for|leave) (?:their|the|his|her) (?:name|phone|number)\b|\bna+m,? (?:aur )?phone\b|फॉर्म/iu,
  },
]

// The owner's own words for each topic, or undefined. A sentence they only just started does not count.
export function mentions(text: string): (string | undefined)[] {
  const started = topics.find(({ start }) => text.trimEnd().endsWith(start))
  const said = started ? text.slice(0, text.lastIndexOf(started.start)) : text
  return topics.map(({ signs }) => {
    const found = signs.exec(said)
    if (!found) return undefined
    const part = [...said.matchAll(/(?:[^,;!?।\n.]|[,.](?=\d))+/g)].find((m) => m.index + m[0].length > found.index)!
    const words = part[0].trim()
    if (words.length <= 70) return words
    // Too long to repeat: from the word that was found, up to a whole word.
    return said.slice(found.index, found.index + 60).replace(/\n.*$/s, '').replace(/\s+\S*$/, '') || found[0]
  })
}
