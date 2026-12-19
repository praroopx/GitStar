import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { resetKeyPool } from './ai.ts'
import { build, type Step } from './build.ts'
import type { Draft } from './blueprint.ts'
import type { DraftSite } from './site.ts'

// A small local server plays both AIs. Each gets a queue of answers.
type Answer = { status: number; body: unknown; headers?: Record<string, string> }
const queue: Record<string, Answer[]> = { main: [], backup: [] }
const seen: { who: string; asked: string; body: string; key: string | null }[] = []
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const who = new URL(request.url).pathname.split('/')[1]!
    const body = await request.text()
    if (who === 'decider') {
      const { input, questions } = JSON.parse(body)
      judged.push({ input, questions: Object.values<any>(questions).map((q) => q.instructions), key: request.headers.get('x-goog-api-key') })
      if (deciderStatus !== 200) return Response.json({ error: 'secret-decider' }, { status: deciderStatus })
      return Response.json({ answers: Object.fromEntries(Object.entries<any>(questions).map(([k, q]) => [k, { noul: score(q.instructions, input) }])) })
    }
    seen.push({ who, asked: JSON.parse(body).response_format.json_schema.name, body, key: request.headers.get('authorization') })
    const next = queue[who]!.shift()
    return next ? Response.json(next.body, next) : new Response('no answer queued', { status: 500 })
  },
})
const judged: { input: string; questions: string[]; key: string | null }[] = []
let deciderStatus = 200
const honest = (question: string) => (question.startsWith('A website for this business says') ? 0.05 : 0.9)
let score: (question: string, about: string) => unknown = honest
const before = { ...process.env }
const logs = [spyOn(console, 'error').mockImplementation(() => {}), spyOn(console, 'warn').mockImplementation(() => {}), spyOn(console, 'log').mockImplementation(() => {})]

const say = (content: unknown): Answer => ({ status: 200, body: { choices: [{ message: { content: JSON.stringify(content) } }] } })
const tooMany = (seconds: string): Answer => ({ status: 429, body: { error: 'secret-main' }, headers: { 'retry-after': seconds } })

const description = 'We run a gym in Pune. People ask for a FREE trial class, then join. I want phone numbers on the website.'
const crmWith = (...fields: string[]): Draft => ({
  name: 'Gym',
  objects: [
    {
      name: 'Member',
      plural: 'Members',
      fields: fields.map((name) => ({ name, type: 'text', options: [] })),
      stages: ['New', 'Joined', 'Said no'],
      samples: [{ stage: 'New', values: [{ field: 'Name', value: 'Sample Sunita' }] }],
    },
  ],
})
const siteAsking = (...fields: string[]): DraftSite => ({
  title: 'Gym',
  colour: '#123456',
  style: 'calm',
  sections: [
    { kind: 'hero', heading: 'A gym in Pune', text: '', items: [], form: null },
    { kind: 'form', heading: 'Free trial', text: '', items: [], form: { recordType: 'Member', stage: 'New', fields, button: 'Book' } },
  ],
})
const crm = crmWith('Name', 'Phone')
const site = siteAsking('Name', 'Phone')

// Stands in for check.ts: the CRM needs a name and a phone, and a form may only ask for what the CRM has.
const check = (_: string, crm: unknown, site: unknown) => {
  const fields = (crm as Draft).objects[0]!.fields.map((f) => f.name)
  const asked = (site as DraftSite).sections.flatMap((s) => s.form?.fields ?? [])
  return {
    crm: ['Name', 'Phone'].filter((name) => !fields.includes(name)).map((name) => `Members have no ${name.toLowerCase()}`),
    site: asked.filter((name) => !fields.includes(name)).map((name) => `The form asks for ${name}, which the CRM does not have`),
  }
}

let steps: Step[] = []
const run = () => build(description, (step) => void steps.push(step), check)
const asked = () => seen.map((s) => s.asked)
const told = (kind: Step['kind']) => steps.filter((s) => s.kind === kind).map((s) => s.text)

beforeEach(() => {
  resetKeyPool()
  delete process.env.LLM_API_KEYS
  delete process.env.LLM_BACKUP_API_KEYS
  steps = []
  seen.length = queue.main!.length = queue.backup!.length = 0
  for (const log of logs) log.mockClear()
  judged.length = 0
  deciderStatus = 200
  score = honest
  delete process.env.DECIDER_API_KEY
  for (const [prefix, who] of [['LLM_', 'main'], ['LLM_BACKUP_', 'backup']] as const) {
    process.env[`${prefix}BASE_URL`] = `http://127.0.0.1:${server.port}/${who}`
    process.env[`${prefix}API_KEY`] = `secret-${who}`
    process.env[`${prefix}MODEL`] = `${who}-model`
  }
})

afterAll(() => {
  server.stop(true)
  for (const log of logs) log.mockRestore()
  for (const key of Object.keys(process.env)) if (/^(LLM|DECIDER)_/.test(key)) delete process.env[key]
  for (const [key, value] of Object.entries(before)) if (/^(LLM|DECIDER)_/.test(key)) process.env[key] = value
})

test('makes a CRM, then a website for it', async () => {
  queue.main!.push(say(crm), say(site))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website'])
  for (const { body } of seen) expect(body).toContain('We run a gym in Pune')
  expect(seen[1]!.body).toContain('Said no')
  expect(seen[1]!.body).not.toContain('Sample Sunita')
  expect(steps).toContainEqual(expect.objectContaining({ text: 'Made 1 record type: Members', kinds: ['Members'] }))
  expect(steps.find((s) => s.forms)!.forms).toEqual([{ name: 'Free trial', kind: 'Members' }])
  expect(told('doing')).toContain('Made a website with 2 sections and 1 form: Free trial')
  expect(steps.every((s) => !Number.isNaN(Date.parse(s.at)))).toBe(true)
})

test('only the part with a problem is made again', async () => {
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), say(site))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'website'])
  const problem = 'The form asks for Age, which the CRM does not have'
  expect(seen[2]!.body).toContain(problem)
  expect(told('found')).toEqual([problem])
  expect(told('fixed')).toEqual([`Fixed: ${problem}`])

  seen.length = 0
  queue.main!.push(say(crmWith('Name')), say(siteAsking('Name')), say(crm))
  expect((await run()).draft).toEqual(crm)
  expect(asked()).toEqual(['crm', 'website', 'crm'])
})

test('a form that a CRM fix breaks is repaired in the same round', async () => {
  queue.main!.push(say(crmWith('Name', 'Mobile')), say(siteAsking('Name', 'Mobile')), say(crm), say(site))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'crm', 'website'])
})

test('a fix that makes things worse is thrown away', async () => {
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), say(siteAsking('Age', 'City')), say(site))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  // The second try starts from the first website, not from the worse one.
  expect(seen[3]!.body).toContain('asks for Age')
  expect(seen[3]!.body).not.toContain('City')
})

test('a worse CRM is thrown away even when the website gets better in the same round', async () => {
  queue.main!.push(say(crmWith('Name')), say(siteAsking('Name', 'Age', 'City')), say(crmWith('Nickname')), say(siteAsking('Name')), say(crm))
  expect(await run()).toEqual({ draft: crm, site: siteAsking('Name'), leftOver: [] })
  expect(seen[3]!.body).not.toContain('Nickname')
})

test('a CRM fix that breaks more than it repairs is thrown away', async () => {
  const first = crmWith('Name', 'Age', 'City')
  const form = siteAsking('Name', 'Age', 'City')
  // The website can't be repaired either, so each round ends worse than it began.
  const round = [say(crm), say(form)]
  queue.main!.push(say(first), say(form), ...round, ...round, ...round)
  expect(await run()).toEqual({ draft: first, site: form, leftOver: ['Members have no phone'] })
  expect(told('fixed')).toEqual([])
})

test('what cannot be fixed is left over for the owner, without asking for the same thing again and again', async () => {
  const broken = siteAsking('Name', 'Age')
  queue.main!.push(say(crm), say(broken), say({ ...broken, title: 'Still broken' }))
  expect((await run()).leftOver).toEqual(['The form asks for Age, which the CRM does not have'])
  expect(asked()).toEqual(['crm', 'website', 'website'])
})

test('when the AI says to wait, the owner is told and the same AI is asked again', async () => {
  queue.main!.push(say(crm), tooMany('0.02'), tooMany('0.02'), say(site))
  expect((await run()).leftOver).toEqual([])
  expect(told('waiting')).toEqual(['The AI is busy. Trying again in 1 second', 'The AI is busy. Trying again in 1 second'])
  expect(seen.map((s) => s.who)).toEqual(['main', 'main', 'main', 'main'])
})

test('the backup takes over when the main AI still refuses after several waits', async () => {
  queue.main!.push(...[1, 2, 3, 4, 5].map(() => tooMany('0')))
  queue.backup!.push(say(crm), say(site))
  expect((await run()).draft).toEqual(crm)
  expect(told('waiting')).toHaveLength(4)
  expect(seen.map((s) => s.who).join()).toBe('main,main,main,main,main,backup,backup')
}, 15_000)

test('a build goes on with the next key when one is limited, and waits only when all are', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2'
  queue.main!.push(tooMany('60'), say(crm), tooMany('1'), say(site))
  expect((await run()).draft).toEqual(crm)
  expect(seen.map((s) => s.key)).toEqual(['Bearer secret-1', 'Bearer secret-2', 'Bearer secret-2', 'Bearer secret-2'])
  expect(told('waiting')).toEqual(['The AI is busy. Trying again in 1 second'])
})

test('a build goes straight to the backup when every key is limited for over a minute', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2'
  queue.main!.push(tooMany('3000'), tooMany('3000'))
  queue.backup!.push(say(crm), say(site))
  expect((await run()).draft).toEqual(crm)
  expect(told('waiting')).toEqual([])
  expect(seen.map((s) => s.who)).toEqual(['main', 'main', 'backup', 'backup'])
})

test('the backup takes over at once when the main AI is down', async () => {
  queue.main!.push({ status: 503, body: {} })
  queue.backup!.push(say(crm), say(site))
  expect((await run()).draft).toEqual(crm)
  expect(told('waiting')).toEqual([])
})

test('a CRM or website that never fits its format means the text was unclear', async () => {
  queue.main!.push(...[1, 2, 3, 4].map(() => say({ ...crm, objects: [] })))
  await expect(run()).rejects.toMatchObject({ reason: 'unclear' })
  queue.main!.push(say(crm), ...[1, 2, 3, 4].map(() => say({ ...site, colour: 'blue' })))
  await expect(run()).rejects.toMatchObject({ reason: 'unclear' })
  expect(seen.every((s) => s.who === 'main')).toBe(true)
})

test('a build that takes over 8 minutes stops, even in the middle of a wait', async () => {
  const timeout = AbortSignal.timeout
  const clock = spyOn(AbortSignal, 'timeout').mockImplementation((ms) => timeout.call(AbortSignal, ms === 480_000 ? 50 : ms))
  queue.main!.push(tooMany('30'))
  await expect(run()).rejects.toMatchObject({ reason: 'busy' })
  clock.mockRestore()
  expect(told('waiting')).toEqual(['The AI is busy. Trying again in 30 seconds'])
  expect(seen).toHaveLength(1)
})

test('no key and no description ever reach a log, an error or a step', async () => {
  queue.main!.push({ status: 401, body: { error: `bad key secret-main for ${description}` } })
  queue.backup!.push({ status: 500, body: { error: `secret-backup ${description}` } })
  const error = await run().catch((e) => e)
  expect(error).toMatchObject({ reason: 'busy' })
  const printed = JSON.stringify([error.message, error.stack, String(error.cause), steps, logs.map((l) => l.mock.calls)])
  expect(printed).not.toContain('secret-')
  expect(printed).not.toContain('gym')
  expect(logs.some((l) => l.mock.calls.length > 0)).toBe(true)
})

// The review: the AI lists what the owner asked for, and Google's decision model says yes or no.
const reviewed = () => Object.assign(process.env, { DECIDER_API_KEY: 'secret-decider', DECIDER_URL: `http://127.0.0.1:${server.port}/decider` })
const wish = (question: string, quote = 'ask for a FREE trial class', where = 'website') => ({ where, question, missing: `Missing: ${question}`, quote })
const wishes = (...list: object[]) => say({ wishes: list })

test('what the owner asked for is checked, and a clear no is fixed and checked again', async () => {
  reviewed()
  const better = { ...site, title: 'Free trial gym' }
  queue.main!.push(say(crm), say(site), wishes(wish('Is the free trial easy to find?'), wish('Is there a phone field?', 'I want phone numbers on', 'crm')), say(better))
  score = (question, about) => (question.includes('easy to find') && !about.includes('Free trial gym') ? 0.03 : honest(question))
  expect(await run()).toEqual({ draft: crm, site: better, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'wishes', 'website'])
  expect(told('found')).toEqual(['Missing: Is the free trial easy to find?.'])
  expect(told('fixed')).toEqual(['Fixed: Missing: Is the free trial easy to find?.'])
  expect(steps.filter((s) => s.quote).map((s) => [s.kind, s.quote])).toEqual([['found', 'ask for a FREE trial class'], ['fixed', 'ask for a FREE trial class']])
  expect(seen[3]!.body).toContain('ask for a FREE trial class')
  expect(judged[0]!.input).not.toContain('Sample Sunita')
  expect(judged[0]!.key).toBe('secret-decider')
})

test('a sentence the description does not support is taken off the website', async () => {
  reviewed()
  const invented = structuredClone(site)
  invented.sections[0]!.text = 'A gym with a steam bath. People can have a free trial class.'
  queue.main!.push(say(crm), say(invented), wishes(), say(site))
  score = (question) => (question.includes('steam bath') ? 0.97 : honest(question))
  expect((await run()).site).toEqual(site)
  expect(told('found')).toEqual(['The website says "A gym with a steam bath.". The description does not say this.'])
  const sentences = judged.flatMap((j) => j.questions)
  expect(sentences.some((q) => q.includes('People can have a free trial class.'))).toBe(true)
  // Facts are compared with the description alone, so the website can't prove itself.
  expect(judged.find((j) => j.questions.some((q) => q.includes('steam bath')))!.input).not.toContain('WEBSITE')
})

test('a wish with an invented or very short quote is never asked', async () => {
  reviewed()
  queue.main!.push(say(crm), say(site), wishes(wish('Are there reviews?', 'Show our five star reviews'), wish('Too short?', 'free trial class'), wish('Does it show the company rate?', 'People ask for a FREE trial'), wish('Real?', 'ask for a "free trial class", THEN join!')))
  await run()
  const questions = judged.flatMap((j) => j.questions)
  expect(questions).toContain('Real?')
  expect(questions).not.toContain('Does it show the company rate?')
  expect(questions).not.toContain('Are there reviews?')
  expect(questions).not.toContain('Too short?')
})

test('an unsure answer is not a problem', async () => {
  reviewed()
  queue.main!.push(say(crm), say(site), wishes(wish('Is it friendly?')))
  score = (question) => (question === 'Is it friendly?' ? 0.24 : 0.73)
  expect((await run()).leftOver).toEqual([])
  expect(seen).toHaveLength(3)
})

test('a fix that makes another answer worse is thrown away', async () => {
  reviewed()
  const worse = { ...site, title: 'Worse' }
  queue.main!.push(say(crm), say(site), wishes(wish('One?'), wish('Two?')), say(worse), say(worse), say(worse))
  score = (question, about) => (question === 'One?' || (question === 'Two?' && about.includes('Worse')) ? 0.01 : honest(question))
  const result = await run()
  expect(result.site).toEqual(site)
  expect(result.leftOver).toHaveLength(1)
})

test('without the decision model the build still finishes, and the owner is told', async () => {
  for (const broken of [() => (deciderStatus = 503), () => (score = () => 'yes'), () => (process.env.DECIDER_URL = 'http://127.0.0.1:1/')]) {
    reviewed()
    deciderStatus = 200
    broken()
    queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), wishes(wish('One?')), say(site))
    const result = await run()
    expect(result.site).toEqual(site)
    expect(result.leftOver).toEqual([expect.stringContaining('could not be compared')])
    score = honest
  }
  expect(JSON.stringify([steps, logs.map((l) => l.mock.calls)])).not.toContain('secret-')
})

test('a list or a fix that cannot be read does not lose the work', async () => {
  reviewed()
  const junk = [1, 2, 3, 4].map(() => say('junk'))
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), ...junk, ...junk, say(site))
  const result = await run()
  expect(result.site).toEqual(site)
  expect(result.leftOver).toEqual([expect.stringContaining('could not be compared')])
})

test('when a fix adds a kind of lead, the owner sees the new list', async () => {
  const two: Draft = { ...crm, objects: [...crm.objects, { ...crm.objects[0]!, name: 'Company', plural: 'Companies' }] }
  queue.main!.push(say(crmWith('Name')), say(siteAsking('Name')), say(two))
  await run()
  expect(steps.at(-2)).toMatchObject({ text: 'Now there are 2 record types and 1 form', kinds: ['Members', 'Companies'], forms: [{ name: 'Free trial', kind: 'Members' }] })
})

test('when a new list alone does not help, the website is changed in the same round to use it', async () => {
  reviewed()
  const two: Draft = { ...crm, objects: [...crm.objects, { ...crm.objects[0]!, name: 'Company', plural: 'Companies' }] }
  const moved = structuredClone(site)
  moved.sections[1]!.form!.recordType = 'Company'
  queue.main!.push(say(crm), say(site), wishes(wish('Do companies have their own list?', 'We run a gym in', 'crm')), say(two), say(moved))
  score = (question, about) => (question.includes('companies') && !about.includes('"recordType":"Company"') ? 0.03 : honest(question))
  expect(await run()).toEqual({ draft: two, site: moved, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'wishes', 'crm', 'website'])
  expect(seen[4]!.body).toContain('Do companies have their own list?')
})

test('a finished CRM and website are kept when the AI gets busy while fixing or listing', async () => {
  const broken = siteAsking('Name', 'Age')
  queue.main!.push(say(crm), say(broken), { status: 503, body: {} })
  expect(await run()).toEqual({ draft: crm, site: broken, leftOver: ['The form asks for Age, which the CRM does not have'] })
  expect(seen.filter((s) => s.who === 'main')).toHaveLength(3)

  resetKeyPool()
  reviewed()
  queue.main!.push(say(crm), say(site), { status: 503, body: {} })
  expect(await run()).toEqual({ draft: crm, site, leftOver: [expect.stringContaining('could not be compared')] })
})

test('what could not be checked again is never called fixed', async () => {
  reviewed()
  const invented = structuredClone(site)
  invented.sections[0]!.text = 'A gym with a steam bath for everyone.'
  queue.main!.push(say(crm), say(invented), wishes(), say(invented), say(invented))
  score = (question) => {
    if (seen.length > 3) return 'the decision model broke during the fix'
    return question.includes('steam bath') ? 0.97 : honest(question)
  }
  const { leftOver } = await run()
  expect(told('fixed')).toEqual([])
  expect(leftOver).toEqual([expect.stringContaining('steam bath'), expect.stringContaining('could not be compared')])
})

test('a long problem reads the same when it is found and when it is fixed', async () => {
  const long = 'Age '.repeat(90).trim()
  queue.main!.push(say(crm), say(siteAsking('Name', long)), say(site))
  await run()
  expect(told('fixed')).toEqual([`Fixed: ${told('found')[0]}`])
})
