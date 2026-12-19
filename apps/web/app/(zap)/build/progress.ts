import { find, findAbout, quotes, type Range } from './words'

export type Step = { kind: 'doing' | 'found' | 'fixed' | 'waiting'; text: string; at: string }
// `kind` is the place of the kind of lead in the CRM, or -1 when we do not know it.
export type Mark = Range & { kind: number }
export type Row = { id: string; name: string; kind: number; state?: 'Mistake found' | 'Fixed' }
export type Progress = {
  stage: number // 0 the CRM, 1 the website, 2 checking
  now: { title: string; lines: string[]; kind: number; words?: Mark; made?: string; wait?: number }
  log: { at: string; bold: string; rest: string }[] // newest first
  kinds: Row[]
  site?: { sections: string; forms: Row[] }
  marks: Mark[]
}

const fixedText = (text: string) => text.replace(/^Fixed: /, '')

// "record type" is a word for the AI. Never inside quotes, because those are names and the owner's words.
export const plainWords = (text: string) =>
  text.replace(/"[^"]*"|\brecord type(s?)\b/g, (found, many?: string) => (found[0] === '"' ? `“${found.slice(1, -1)}”` : many ? 'kinds of leads' : 'kind of lead'))

// "3 record types: A, B, C". A name can have a comma, and a long list is cut off: then we show only the names we are sure of.
function names(list: string, count: string, cut: boolean) {
  const all = list.split(', ')
  if (cut) return all.slice(0, -1)
  return all.length === Number(count) ? all : []
}

// Reads the steps of a build. They are sentences for the owner, so this knows the few that name what was made (build.ts in the API).
export function progress(steps: Step[], description: string): Progress {
  let kinds: Row[] = []
  let site: Progress['site']
  const open: string[] = []
  const fixed: string[] = []
  for (const { kind, text } of steps) {
    const cut = text.length >= 300
    const made = /^Made (\d+) record types?: (.+)$/s.exec(text)
    if (made) kinds = names(made[2]!, made[1]!, cut).map((name, i) => ({ id: `kind-${i}`, name, kind: i }))
    const page = /^Made a website with (\d+ sections?)(?: and (\d+) forms?: (.+))?$/s.exec(text)
    if (page) site = { sections: page[1]!, forms: page[3] ? names(page[3], page[2]!, cut).map((name, i) => ({ id: `form-${i}`, name, kind: -1 })) : [] }
    if (kind === 'found') open.push(text)
    if (kind === 'fixed') {
      fixed.push(fixedText(text))
      const at = open.indexOf(fixedText(text))
      if (at >= 0) open.splice(at, 1)
    }
  }

  // What a sentence is about. The longest name wins, so "Trial Member" is not "Member".
  const kindIn = (text: string) => [...kinds].sort((a, b) => b.name.length - a.name.length).find((k) => find(text.replace(/"[^"]*"/g, ' '), k.name))
  const formIn = (text: string) => site?.forms.find((form) => quotes(text).includes(form.name))
  const problems = [...fixed, ...open]
  for (const form of site?.forms ?? []) form.kind = kindIn(problems.find((text) => formIn(text) === form) ?? '')?.kind ?? -1
  const state = (about: (text: string) => boolean) => (open.some(about) ? 'Mistake found' : fixed.some(about) ? 'Fixed' : undefined)
  for (const form of site?.forms ?? []) form.state = state((text) => formIn(text) === form)
  for (const row of kinds) row.state = state((text) => !formIn(text) && kindIn(text) === row)

  const link = (text: string): Pick<Progress['now'], 'kind' | 'words' | 'made'> => {
    const row = formIn(text) ?? kindIn(text)
    const kind = kindIn(text)?.kind ?? row?.kind ?? -1
    const quoted = quotes(text).map((quote) => find(description, quote)).find(Boolean)
    const words = quoted ?? (kind >= 0 ? findAbout(description, kinds[kind]!.name) : undefined)
    return { kind, words: words && { ...words, kind }, made: row?.id }
  }

  const last = steps.at(-1)
  let now: Progress['now'] = { title: 'Getting started', lines: [], kind: -1 }
  if (last?.kind === 'waiting') now = { title: last.text.split('. ')[0]!, lines: [], kind: -1, wait: Number(/(\d+) second/.exec(last.text)?.[1] ?? 0) }
  else if (last) {
    const fixing = last.text.startsWith('Fixing ')
    const [title = '', ...rest] = last.kind === 'found' ? ['Found a mistake', last.text] : last.kind === 'fixed' ? ['Fixed', fixedText(last.text)] : last.text.split(/: (.*)/s)
    const lines = fixing ? open : rest
    const linked = last.kind !== 'doing' || fixing ? lines.map(link) : []
    const best = linked.find((l) => l.words) ?? linked.find((l) => l.made)
    now = { title: plainWords(title), lines: lines.filter(Boolean).map(plainWords), kind: -1, ...best }
  }

  // With the comma or full stop behind it, so no gap is drawn before that.
  const whole = (mark: Mark): Mark => ({ ...mark, end: mark.end + (/^[,.;:!?।]/.test(description.slice(mark.end)) ? 1 : 0) })
  const marks: Mark[] = []
  const all = [now.words, ...problems.map((text) => link(text).words), ...kinds.map(({ name, kind }) => ({ ...(findAbout(description, name) ?? { start: 0, end: 0 }), kind }))]
  for (const mark of all) if (mark && mark.end && !marks.some((m) => m.start < mark.end && mark.start < m.end)) marks.push(whole(mark))

  return {
    stage: site ? 2 : kinds.length || steps.some((s) => s.text === 'Writing the website') ? 1 : 0,
    now,
    log: steps.map(entry).reverse(),
    kinds,
    site,
    marks: marks.sort((a, b) => a.start - b.start),
  }
}

function entry({ kind, text, at }: Step) {
  if (kind === 'found') return { at, bold: 'Found a mistake.', rest: plainWords(text) }
  if (kind === 'fixed') return { at, bold: 'Fixed:', rest: plainWords(fixedText(text)) }
  if (kind === 'waiting') return { at, bold: `Waited${/ \d+ seconds?/.exec(text)?.[0] ?? ''}.`, rest: `${text.split('. ')[0]!.replace(' is ', ' was ')}.` }
  const [bold = '', rest = ''] = plainWords(text).split(/ (.*)/s)
  return { at, bold, rest }
}

// What is left at the end still has the instruction for the AI behind it. The owner needs what is wrong, and their own words.
// The same rule as forOwner in build.ts of the API.
export function leftOverForOwner(problem: string, description: string) {
  const quote = /you wrote "([^"]+)"\.?$/.exec(problem)?.[1]
  const wrote = quote && find(description, quote)
  const text = problem.replace(/(?<=\.) (?:Remove|Add|Ask|Move|Keep|Make|The closest|It must)\b.*$/s, '')
  return { text: plainWords(text), quote: wrote && description.slice(wrote.start, wrote.end) }
}

// "1 min 04 s"
export function duration(ms: number) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} min ${String(seconds % 60).padStart(2, '0')} s`
}
export const clock = (ms: number) => `${Math.floor(Math.max(0, ms) / 60_000)}:${String(Math.floor(Math.max(0, ms) / 1000) % 60).padStart(2, '0')}`
