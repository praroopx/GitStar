import type { z } from 'zod'
import { Draft } from './blueprint.ts'
import { DraftSite } from './site.ts'

type RecordType = Draft['objects'][number]
type Section = DraftSite['sections'][number]

// Decides without any AI whether a build is good. Each problem is written for the AI that fixes it and the owner who reads it.
export function checkBuild(description: string, crm: unknown, site: unknown): { crm: string[]; site: string[] } {
  const draft = Draft.safeParse(crm)
  const page = DraftSite.safeParse(site)
  const mixed = draft.success && page.success ? mixedLeads(page.data.sections, draft.data.objects) : { crm: [], site: [] }
  return {
    crm: draft.success ? mixed.crm : shapeProblems('CRM', crm, draft.error),
    site: page.success
      ? [...new Set([...sectionProblems(page.data.sections, draft.data?.objects), ...mixed.site, ...inventedFacts(String(description), page.data)])]
      : shapeProblems('website', site, page.error),
  }
}

const short = (text: string, max = 100) => (text.length > max ? `${text.slice(0, max).toWellFormed()}...` : text)
const list = (names: string[], word = 'and') => names.map((n) => `"${n}"`).join(', ').replace(/, (?="[^"]*"$)/, ` ${word} `)

function shapeProblems(what: string, input: unknown, error: z.ZodError) {
  return error.issues.slice(0, 10).map(({ path, message }) => {
    let at = input as any
    const place = path.map((key) => {
      at = at?.[key]
      if (typeof key !== 'number') return `, ${String(key)}`
      const name = at?.name ?? at?.heading ?? at?.title
      return typeof name === 'string' && name ? ` "${short(name, 60)}"` : ` number ${key + 1}`
    })
    return `In the ${what}${place.join('')}: ${short(message, 200)}`
  })
}

function sectionProblems(sections: Section[], recordTypes?: RecordType[]) {
  const problems: string[] = []
  const heroes = sections.filter((s) => s.kind === 'hero').length
  if (heroes === 0) problems.push('Add a hero section at the top of the website.')
  else if (sections[0]!.kind !== 'hero') problems.push('Move the hero section to the top of the website.')
  if (heroes > 1) problems.push(`The website has ${heroes} hero sections. Keep only the first.`)
  if (!sections.some((s) => s.kind === 'form')) problems.push('The website has no form, so visitors cannot become leads. Add a form section.')
  for (const { kind, heading, items, form } of sections) {
    if (['cards', 'steps', 'prices', 'questions'].includes(kind) && items.length === 0) problems.push(`The ${kind} section "${heading}" has no items. Add some or remove the section.`)
    if (kind === 'form' && !form) problems.push(`The form section "${heading}" has no form. Add the form or remove the section.`)
    if (kind !== 'form' && form) problems.push(`The section "${heading}" has a form but its kind is ${kind}. Make the kind form, or remove the form.`)
    if (kind === 'form' && form && recordTypes) problems.push(...formProblems(`The form "${heading}"`, form, recordTypes))
  }
  return problems
}

const generic = /^(?:with|your|free|form|book|booking|request|enquir(?:y|ies)|inquir(?:y|ies)|interest|lead|leads|today|here|contact|apply|join)$/
const topics = (text: string) => text.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 3 && !generic.test(word))
const related = (a: string, b: string) => topics(a).some((word) => topics(b).some((other) => word.startsWith(other) || other.startsWith(word)))

// A company asking for 50 memberships is not a trial lead. Owners handle those differently, so they need their own list.
function mixedLeads(sections: Section[], recordTypes: RecordType[]) {
  const problems = { crm: [] as string[], site: [] as string[] }
  const forms = sections.flatMap(({ heading, form }) => (form ? [{ heading, type: form.recordType }] : []))
  forms.forEach(({ heading, type }, i) => {
    const first = forms.slice(0, i).find((f) => f.type === type)
    if (!first || related(first.heading, heading) || !recordTypes.some((r) => r.name === type)) return
    // The first real word is what the form is about: a "Corporate Membership" is about a company, not a member.
    const [subject = ''] = topics(heading)
    const better = recordTypes.find((r) => !forms.some((f) => f.type === r.name) && related(r.name, subject))
    if (better) problems.site.push(`The form "${heading}" saves as ${type}, like the form "${first.heading}". Make it use the record type "${better.name}" and ask for its fields.`)
    else problems.crm.push(`The forms "${first.heading}" and "${heading}" both save as ${type}. Add a record type for "${heading}", with its own stages and fields.`)
  })
  return problems
}

function formProblems(the: string, form: NonNullable<Section['form']>, recordTypes: RecordType[]) {
  const type = recordTypes.find((r) => r.name === form.recordType)
  if (!type) return [`${the} uses the record type "${short(form.recordType)}", which is not in the CRM. ${instead(form.recordType, recordTypes.map((r) => r.name))}`]
  const problems: string[] = []
  const free = type.fields.filter((f) => f.type !== 'person' && !form.fields.includes(f.name)).map((f) => f.name)
  for (const name of new Set(form.fields)) {
    const field = type.fields.find((f) => f.name === name)
    if (!field) problems.push(`${the} asks for "${short(name)}", which is not a field of ${type.name}. ${instead(name, free)}`)
    if (field?.type === 'person') problems.push(`${the} asks for "${name}", which is a teammate. Visitors must not choose a teammate. Remove it from the form.`)
    if (field?.type === 'money' && !/budget/i.test(name)) problems.push(`${the} asks for "${name}", which is a price. Visitors cannot know it. Remove it from the form.`)
    if (form.fields.filter((f) => f === name).length > 1) problems.push(`${the} asks for "${short(name)}" more than once. Ask once.`)
  }
  const first = type.fields[0]!.name
  if (!form.fields.includes(first)) problems.push(`${the} must ask for "${first}", because every ${type.name} needs it.`)
  const stage = type.stages[0] ?? null
  if (form.stage !== stage) problems.push(`${the} has the wrong stage. ${stage === null ? `${type.name} has no stages, so it must be null.` : `It must be "${stage}", the first stage of ${type.name}.`}`)
  const contact = type.fields.filter((f) => f.type === 'phone' || f.type === 'email').map((f) => f.name)
  if (contact.length && !contact.some((name) => form.fields.includes(name))) problems.push(`${the} does not ask how to reach the visitor. Add ${list(contact, 'or')}.`)
  return problems
}

function instead(wrong: string, names: string[]) {
  if (names.length === 0) return 'Remove it.'
  const letters = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
  const asked = letters(short(wrong))
  // "Phone Number" means "Phone", however many letters are extra.
  const words = (text: string) => ` ${text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `
  const far = (name: string) => (words(short(wrong)).includes(words(name)) ? 0 : distance(asked, letters(name)))
  const [best] = names.map((name) => ({ name, far: far(name) })).sort((a, b) => a.far - b.far)
  return best!.far <= asked.length / 3 ? `The closest is "${best!.name}".` : `Remove it or use one of these: ${list(names, 'or')}.`
}

// How many letters to add, remove or change to get from a to b.
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1))
    row = next
  }
  return row[b.length]!
}

// shortcut: compares numbers, not meaning, so "12 teachers" passes when only a batch of 12 is mentioned. The AI review can catch those.
function inventedFacts(description: string, site: DraftSite) {
  const problems: string[] = []
  const owner = plain(description).toLowerCase()
  const known = knownFacts(owner)
  const counted = Math.max(longestList(owner), ...site.sections.map((s) => s.items.length))
  // Worked out once, because a long description is slow to search for every sentence.
  const missing = claims.filter((claim) => !claimed(owner, claim.owner))
  const check = (the: string, text: string, kind?: Section['kind']) => {
    for (const sentence of text.split(/(?<=[.!?])\s+|\n+/)) {
      const says = `${the} says "${short(sentence.trim())}"`
      const { addresses, rest } = takeAddresses(plain(sentence))
      const invented = addresses.filter((a) => !mentions(owner, bare(a)))
      for (const fact of facts(rest.toLowerCase())) if (!fact.keys.some((key) => known.has(key)) && !harmless(fact, known, counted, kind)) invented.push(fact.said)
      if (invented.length) problems.push(`${says}. The description does not mention ${[...new Set(invented)].join(', ')}. Remove it, or use what the description says.`)
      if (/^(do|does|is|are|can|could|will|would)\b.*\?$/i.test(sentence.trim())) continue
      for (const claim of missing) {
        if (claimed(plain(sentence).toLowerCase(), claim.site)) problems.push(`${says}. The description has no ${claim.name}. Remove it.`)
      }
    }
    const quote = plain(text).match(kind && kind !== 'hero' ? /^"([^"]{12,})"|"([^"]{12,})"\s*-/ : /"([^"]{12,})"\s*-/)
    const words = (quote?.[1] ?? quote?.[2])?.toLowerCase().replace(/[.!?,\s]+$/, '')
    if (words && !owner.includes(words)) problems.push(`${the} has a quote that is not in the description: "${short(words)}". Remove it.`)
    else if (kind && ['hero', 'cards', 'text'].includes(kind) && praise.test(plain(text)) && !text.trim().endsWith('?') && missing.includes(claims[0]!)) {
      problems.push(`${the} says "${short(text.trim())}", which reads like a review. The description has no reviews. Remove it.`)
    }
  }
  check('The website title', site.title)
  for (const { kind, heading, text, items, form } of site.sections) {
    const the = `The section "${heading}"`
    check(the, heading)
    check(the, text)
    for (const item of items) {
      check(the, item.title, kind)
      check(the, item.text, kind)
    }
    if (form) check(the, form.button)
  }
  return problems
}

const people = 'people|parents|students|learners|customers|clients|patients|families|guests|members|users|schools|businesses|companies'
const whose = `(?:our |your |the |other |happy )*(?:${people})`
const reviews = `\\btestimonials?\\b|\\b(?:top|highly|best)[- ]rated\\b|\\b(?:5|five)[- ]stars?\\b|[★⭐]|\\b[45]\\.\\d[ -]?stars?\\b|\\b[1-5](?:\\.\\d)? out of (?:5|five)\\b|\\b[1-5]\\.\\d ?/ ?5\\b|\\bsuccess stories\\b|\\b(?:what ${whose} (?:are |have )?(?:say|said|think|love)|(?<!to )(?:hear|words) from ${whose}\\b)`
const praise = /\bmy (?:son|daughter|child|children|kids?)\b|(?:^|[,-] ?)(?:mother|father|mum|mom|dad|parent) of\b|'s (?:mother|father|mum|mom|dad)\b/i
const awards = '\\baward[- ]winning\\b|\\bawards?\\b(?! (?:certificates?|marks|points)\\b)|\\bawarded (?:the |as )?(?:best|top)\\b|(?<!step |question )(?:#1|\\bno\\. ?1|\\bnumber one)\\b(?! (?:priority|goal|focus|concern))'
const guarantees = '\\bguarantee[sd]?\\b|\\bmoney[- ]back\\b|\\brisk[- ]free\\b|\\bwarrant(?:y|ies)\\b'
const large = `\\b(?:hundreds|thousands|lakhs|crores|millions|dozens) of\\b`
// The owner's words count more loosely than the website's. A plain "review" on the website is often a verb.
const claims = [
  {
    name: 'reviews',
    site: new RegExp(`${reviews}|\\b(?:our|real|happy|star|google|read|(?:customer|client|parent|student|patient|guest)(?:'s|s'?)?) reviews\\b(?! (?:your|each|every|the)\\b)|^reviews\\W*$|\\breviews from\\b`, 'g'),
    owner: new RegExp(`${reviews}|\\breviews\\b|\\brat(?:ed|ings?)\\b|\\bfeedback\\b|\\bstars?\\b`, 'g'),
  },
  { name: 'awards', site: new RegExp(awards, 'g'), owner: new RegExp(`${awards}|\\bprizes?\\b|\\btroph(?:y|ies)\\b`, 'g') },
  { name: 'guarantee', site: new RegExp(guarantees, 'g'), owner: new RegExp(guarantees, 'g') },
  { name: 'number to support words like "Hundreds of"', site: new RegExp(large, 'g'), owner: new RegExp(`${large}|\\d{3,} (?:\\w+ )?(?:${people})\\b`, 'g') },
]

// "I don't want fake reviews" and "we do not guarantee marks" are not claims.
const not = /(?:\b(?:no(?! questions)|not(?! only| just| happy| satisfied| sure)|never|without|avoid|fake|jhoothe?|jhuthe?|nakli|cannot|dont|nor)\b|n't\b(?! forget| miss| happy| satisfied| sure))(?!.*, (?:we|our|you|i)\b)/
const notAfter = /^ ?(?:are|is|should|must|can|do)?(?: not|n't| never| mat| nahi+n?)\b/
function claimed(text: string, pattern: RegExp) {
  return text.split(/[!?;\n]|\.(?!\s?\d)| but /).some((clause) =>
    [...clause.trim().matchAll(pattern)].some((m) => !not.test(m.input.slice(0, m.index)) && !notAfter.test(m.input.slice(m.index + m[0].length))),
  )
}

// The AI likes unusual dashes, spaces and quote marks.
function plain(text: string) {
  return text
    .normalize('NFKC')
    .replace(/[\u00ad\u200b-\u200d\ufeff]/g, '')
    .replace(/[\u2010-\u2015\u2212]/g, '-')
    .replace(/[“”„«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966))
    .replace(/[^\S\n]+/g, ' ')
}

const bare = (address: string) => address.toLowerCase().replace(/^(https?:\/\/)?(www\.)?((instagram|facebook|youtube|twitter|linkedin)\.com\/(?=.))?@?|[/.,;:!?)"']+$/g, '')
// As whole words, so "info@steps.co" is not found in "info@steps.com".
const mentions = (text: string, address: string) => text.split(address).some((part, i, parts) => i > 0 && !/\w$/.test(parts[i - 1]!) && !/^\w/.test(part))
function takeAddresses(text: string) {
  const addresses: string[] = []
  // A web ending counts only in small letters, so "B.Com" is a degree.
  const rest = text.replace(/[\w.+-]{0,64}@[A-Za-z][\w-]*(?:\.[\w-]+)*|(?:https?:\/\/|\bwww\.)\S+|\b[\w-]{2,63}(?:\.[\w-]{2,63})*\.(?:com|in|org|net|co|io|info|biz|shop|store|online|edu|app)\b(?:\/\S*)?/g, (found) => {
    addresses.push(found.replace(/[/.,;:!?)"']+$/, ''))
    return ' | '
  })
  return { addresses, rest }
}

const ones = 'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'.split(' ')
const tens = 'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ')
const numberWord = new RegExp(`\\b(?:(${tens.join('|')})(?:[ -](${ones.slice(0, 9).join('|')}))?|(${ones.join('|')}))\\b`, 'g')
const ordinals = 'first second third fourth fifth sixth seventh eighth ninth tenth eleventh twelfth'.split(' ')
const units: Record<string, number> = { hundred: 100, dozen: 12, thousand: 1e3, k: 1e3, lakh: 1e5, lac: 1e5, million: 1e6, crore: 1e7, cr: 1e7, billion: 1e9 }
const unit = `(?:${Object.keys(units).join('|')})s?\\b`
const unitNumber = new RegExp(`(?<![a-z\\d.,])\\d[\\d,]*(?:\\.\\d+)? ?${unit}(?: (?:and )?\\d[\\d,]*(?:\\.\\d+)? ?${unit})*(?:(?<=hundred) (?:and )?\\d{1,2}\\b)?`, 'g')
// In "10 to 12 thousand" the 10 is a thousand too.
const rangeUnit = new RegExp(`(?<![a-z\\d.,])(\\d{1,3}(?:\\.\\d+)?) ?(?:-|to|or|(?<=between \\S+ )and) ?(?=(\\d{1,3}(?:\\.\\d+)?) ?(${unit}|%|per ?cent\\b))`, 'g')
const toNumber = (text: string) => Number(text.replaceAll(',', ''))

// "two thousand five hundred", "2.5k" and "Rs. 2500" all become 2500.
function digits(text: string) {
  return text
    .replace(/\b([ap])\. ?m\b\.?/g, '$1m')
    .replace(/\b(?:12 )?(?:noon|midday)\b/g, '12 pm')
    .replace(/\b(?:12 )?midnight\b/g, '12 am')
    .replace(/\b(?:rs|inr|usd|aed|eur|gbp)\.? ?(?=\d)/g, '₹')
    .replace(/(\d) ?[x×] ?(?=\d)/g, '$1 x ')
    .replace(/(?:©|\(c\)|\bcopyright\b) *\d{4}/g, ' | ')
    .replace(numberWord, (_, ten?: string, one?: string, small?: string) => String(ten ? (tens.indexOf(ten) + 2) * 10 + ones.indexOf(one ?? '') + 1 : ones.indexOf(small!) + 1))
    .replace(new RegExp(`\\ba (?=${unit})`, 'g'), '1 ')
    .replace(/(\d) and a half\b/g, '$1.5')
    .replace(rangeUnit, (all, from: string, to: string, word: string) => (Number(from) < Number(to) ? `${from} ${word}${all.slice(from.length)}` : all))
    .replace(unitNumber, (run) => {
      const sums = [0]
      let last = Infinity
      for (const [, n, name] of run.matchAll(/(\d[\d,]*(?:\.\d+)?) ?([a-z]+)?/g)) {
        const size = name && name !== 'and' ? (units[name] ?? units[name.replace(/s$/, '')]!) : 1
        const value = Math.round(toNumber(n!) * size * 100) / 100
        if (size < last) sums[sums.length - 1]! += value
        else sums.push(value)
        last = size
      }
      return sums.join(' ; ')
    })
    // "One" is usually harmless, but a reply "in one hour" is a promise.
    .replace(/(?<![\d.,:])1[ -](hour|minute)\b/g, (_, word) => (word === 'hour' ? '60 minutes' : '60 seconds'))
    // Prices from low to high, not a phone number like 98765-43210.
    .replace(/(?<![\d-])(\d{2,4}00) ?- ?(\d{2,4}00)(?![\d-])/g, (all, from, to) => (Number(from) < Number(to) ? `${from} to ${to}` : all))
}

type Fact = { said: string; keys: string[]; number?: number; before: string; after: string }

// `keys` are the ways to write the same fact. One of them in the description is enough.
function facts(text: string): Fact[] {
  const found: Fact[] = []
  let rest = digits(text)
  const take = (pattern: RegExp, read: (m: string[]) => Pick<Fact, 'keys' | 'number'>) => {
    rest = rest.replace(pattern, (...m) => {
      const at = m.findIndex((x) => typeof x === 'number')
      const [said, offset, whole] = [m[0] as string, m[at] as number, m[at + 1] as string]
      found.push({ said: said.trim(), ...read(m.slice(0, at)), before: whole.slice(Math.max(0, offset - 30), offset), after: whole.slice(offset + said.length, offset + said.length + 40) })
      return ' | '
    })
  }
  const time = (hour: string, minute = '0', half?: string) => ((Number(hour) % 12) + (half === 'pm' ? 12 : 0)) * 60 + Number(minute)
  const key = (minutes: number) => `time ${(minutes + 1440) % 1440}`
  take(/(?<![\d+])\+?(?:\d(?:[ ()-]{1,2}|\.)?){9,12}\d(?!\d)/g, ([all]) => {
    // Every 10 digits in a row, because a country code or the next number in the sentence can be attached.
    const row = all!.replace(/\D/g, '')
    return { keys: Array.from({ length: row.length - 9 }, (_, i) => `phone ${row.slice(i, i + 10)}`) }
  })
  take(/(?<![\d.])(\d{1,2})(?:[:.](\d\d))? ?(?:-|to|till|until) ?(?=(\d{1,2})(?:[:.](\d\d))? ?(am|pm)\b)/g, ([, h, m, endH, endM, half]) => {
    // In "10-1 pm" the 10 is in the morning.
    const start = time(h!, m, half)
    return { keys: [key(start < time(endH!, endM, half) ? start : start - 720)] }
  })
  take(/(?<![\d.])(\d{1,2})(?:[:.](\d\d))? ?(am|pm)\b/g, ([, h, m, half]) => ({ keys: [key(time(h!, m, half))] }))
  take(/(?<!\d)([01]?\d|2[0-3]):([0-5]\d)(?!\d)/g, ([, h, m]) => {
    const minutes = Number(h) * 60 + Number(m)
    return { keys: h!.startsWith('0') || Number(h) > 12 ? [key(minutes)] : [key(minutes), key(minutes + 720)] }
  })
  take(/(?<![a-z\d])(\d{1,3}(?:,\d{2,3})*,\d{3}(?!\d)|\d+)(\.\d+)? ?(%|percent\b|per cent\b|l\b|m\b)?/g, ([, whole, part = '', mark]) => {
    const number = toNumber(whole + part)
    if (mark && mark !== 'l' && mark !== 'm') return { keys: [`${number}%`] }
    return { keys: [`${number}`, ...(mark ? [`${Math.round(number * (mark === 'l' ? 1e5 : 1e6))}`] : [])], number }
  })
  return found
}

const hindiNumbers = ['ek', 'do|dono', 'teen', 'ch[a]+r', 'pa+n?ch', 'chhe|chah|che', 'saat', 'aath', 'nau', 'das', 'gya+rah', 'ba+rah']
const roman = ['ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x', 'xi', 'xii']

// The description's facts, and the ones that follow from them.
function knownFacts(text: string) {
  const owner = text.replace(new RegExp(`\\b(?:${ordinals.join('|')})\\b`, 'g'), (word) => `${ordinals.indexOf(word) + 1}th`)
  const known = new Set<string>()
  const add = (...numbers: number[]) => numbers.forEach((n) => known.add(`${Math.round(n * 100) / 100}`))
  for (const { keys, number, before, after } of facts(owner)) {
    for (const key of keys) {
      known.add(key)
      if (!key.startsWith('time')) continue
      const minutes = Number(key.slice(5))
      const hour = Math.floor(minutes / 60)
      const past = (minutes % 60) / 100 // 5:30 is also written 5.30
      add(hour + past, (hour % 12 || 12) + past)
    }
    if (number === undefined) continue
    if (/^[ -]?hours?\b/.test(after)) add(number * 60)
    if (/^[ -]?min/.test(after)) add(number / 60)
    if (/^[ -]?weeks?\b/.test(after)) add(number * 7)
    if (/^[ -]?years?\b/.test(after)) add(number * 12)
    if (number <= 12 && (/(?:\b(?:from|at|by|to|till|until|before|after|se|subah|shaam|sham|raat|dopahar)|-) ?$/.test(before) || /^ ?(?:-|to\b|till\b|until\b|o'clock|in the |se\b|baje\b|tak\b)/.test(after))) {
      const minutes = (Math.floor(number) % 12) * 60 + Math.round((number % 1) * 100) // 10.30 is half past ten
      known.add(`time ${minutes}`).add(`time ${minutes + 720}`)
    }
  }
  for (const [, from, to] of digits(owner).matchAll(/(?<!\d)(\d{1,4})(?:st|nd|rd|th)? ?(?:-|to|till|until) ?(?:class |grade )?(\d{1,4})(?!\d)/g)) {
    for (let n = Number(from); n < Number(to) && Number(to) - Number(from) <= 20; n++) add(n)
  }
  for (const [numeral] of owner.matchAll(/\b[xvi]{1,4}\b/g)) if (roman.includes(numeral)) add(roman.indexOf(numeral) + 2)
  // "VIII to X" leaves out IX.
  for (const [, from, to] of owner.matchAll(/\b([xvi]{1,4}) ?(?:-|to) ?([xvi]{1,4})\b/g)) for (let n = roman.indexOf(from!); n >= 0 && n < roman.indexOf(to!); n++) add(n + 2)
  if (/\b(?:both|couple|pair|twice)\b/.test(owner)) add(2)
  if (/\byearly\b|\b(?:a|per) year\b/.test(owner)) add(12)
  if (/\bthrice\b/.test(owner)) add(3)
  // "do" and "teen" are also English words, so these count only in a text that is clearly Hindi.
  if ((owner.match(/\b(?:hai|hain|ka|ki|ke|ko|mein|aur|nahi|karte|wale)\b/g)?.length ?? 0) >= 3) {
    hindiNumbers.forEach((words, i) => new RegExp(`\\b(?:${words})\\b`).test(owner) && add(i + 1))
  }
  if (/\b(?:free|zero|no)\b/.test(owner)) add(0)
  if (/\bhalf(?: an)?[ -]hour/.test(owner)) add(30)
  if (/\b(?:an|per) hour/.test(owner)) add(60)
  if (/\bhalf (?:price|off)/.test(owner)) known.add('50%')
  if (/\b(?:every ?day|daily|all days)\b|\bmon\w* ?(?:to|-) ?sun/.test(owner)) add(7)
  if (/\bmon\w* ?(?:to|-) ?sat|\b(?:closed|except)(?: on)? sunday|\bsunday (?:ko )?(?:band|bandh|closed|off|chutti)\b/.test(owner)) add(6)
  if (/\bmon\w* ?(?:to|-) ?fri/.test(owner)) add(5)
  if (/\b(?:always open|round the clock|day and night)\b/.test(owner)) add(24, 7)
  return known
}

// "Maths, Science and English" lets the website say "three subjects".
function longestList(owner: string) {
  const inLine = owner.split(/[.;:!?\n]/).map((s) => s.replace(/,(?=\d)/g, '').split(/,(?: and| or)?| and | or | & /).length)
  return Math.max(...inLine, owner.split('\n').filter((line) => /^\s*(?:[-*•]|\d+[.)])/.test(line)).length)
}

// Numbers that count something on the page, or follow from the description, rather than claim something new.
function harmless({ number: n, before, after }: Fact, known: Set<string>, counted: number, kind?: Section['kind']) {
  if (n === undefined) return false
  if (n === 1 || /^[ -]?digits?\b/.test(after)) return true
  if (/^\+? ?(?:\w+ )?years?\b/.test(after)) return [n - 1, n, n + 1].some((years) => known.has(`${new Date().getFullYear() - years}`))
  if (n > 14) return false
  if (/\b(?:step|question|part|option|phase|stage)s? ?(?:no\.? ?)?#?$/.test(before)) return true
  if (!before.trim() && (/^[.)]/.test(after) || (kind === 'steps' && !after.trim()))) return true
  const noun = /^ (?:[a-z'-]+ ){0,2}?(?:(steps|ways|reasons|questions|tips)|services|courses|subjects|options|plans|packages|programmes|programs|boards|types|kinds|treatments|products|categories|topics|classes of)\b/.exec(after)
  return !!noun && (!!noun[1] || n <= counted)
}
