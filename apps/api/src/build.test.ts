import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { build, type Step } from './build.ts'
import type { Draft } from './blueprint.ts'
import type { DraftSite } from './site.ts'

// A small local server plays both AIs. Each gets a queue of answers.
type Answer = { status: number; body: unknown; headers?: Record<string, string> }
const queue: Record<string, Answer[]> = { main: [], backup: [] }
const seen: { who: string; asked: string; body: string }[] = []
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const who = new URL(request.url).pathname.split('/')[1]!
    const body = await request.text()
    seen.push({ who, asked: JSON.parse(body).response_format.json_schema.name, body })
    const next = queue[who]!.shift()
    return next ? Response.json(next.body, next) : new Response('no answer queued', { status: 500 })
  },
})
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
const noProblems = { problems: [] }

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
  steps = []
  seen.length = queue.main!.length = queue.backup!.length = 0
  for (const log of logs) log.mockClear()
  for (const [prefix, who] of [['LLM_', 'main'], ['LLM_BACKUP_', 'backup']] as const) {
    process.env[`${prefix}BASE_URL`] = `http://127.0.0.1:${server.port}/${who}`
    process.env[`${prefix}API_KEY`] = `secret-${who}`
    process.env[`${prefix}MODEL`] = `${who}-model`
  }
})

afterAll(() => {
  server.stop(true)
  for (const log of logs) log.mockRestore()
  for (const key of Object.keys(process.env)) if (key.startsWith('LLM_')) delete process.env[key]
  for (const [key, value] of Object.entries(before)) if (key.startsWith('LLM_')) process.env[key] = value
})

test('makes a CRM, then a website for it, then has both reviewed', async () => {
  queue.main!.push(say(crm), say(site), say(noProblems))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'review'])
  for (const { body } of seen) expect(body).toContain('We run a gym in Pune')
  expect(seen[1]!.body).toContain('Said no')
  expect(seen[1]!.body).not.toContain('Sample Sunita')
  expect(seen[2]!.body).not.toContain('Sample Sunita')
  expect(told('doing')).toContain('Made 1 record type: Members')
  expect(told('doing')).toContain('Made a website with 2 sections and 1 form: Free trial')
  expect(steps.every((s) => !Number.isNaN(Date.parse(s.at)))).toBe(true)
})

test('only the part with a problem is made again', async () => {
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), say(site), say(noProblems))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'website', 'review'])
  const problem = 'The form asks for Age, which the CRM does not have'
  expect(seen[2]!.body).toContain(problem)
  expect(told('found')).toEqual([problem])
  expect(told('fixed')).toEqual([`Fixed: ${problem}`])

  seen.length = 0
  queue.main!.push(say(crmWith('Name')), say(siteAsking('Name')), say(crm), say(noProblems))
  expect((await run()).draft).toEqual(crm)
  expect(asked()).toEqual(['crm', 'website', 'crm', 'review'])
})

test('a form that a CRM fix breaks is repaired in the same round', async () => {
  queue.main!.push(say(crmWith('Name', 'Mobile')), say(siteAsking('Name', 'Mobile')), say(crm), say(site), say(noProblems))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(asked()).toEqual(['crm', 'website', 'crm', 'website', 'review'])
})

test('a fix that makes things worse is thrown away', async () => {
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), say(siteAsking('Age', 'City')), say(site), say(noProblems))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  // The second try starts from the first website, not from the worse one.
  expect(seen[3]!.body).toContain('asks for Age')
  expect(seen[3]!.body).not.toContain('City')
})

test('a worse CRM is thrown away even when the website gets better in the same round', async () => {
  queue.main!.push(say(crmWith('Name')), say(siteAsking('Name', 'Age', 'City')), say(crmWith('Nickname')), say(siteAsking('Name')), say(crm), say(noProblems))
  expect(await run()).toEqual({ draft: crm, site: siteAsking('Name'), leftOver: [] })
  expect(seen[3]!.body).not.toContain('Nickname')
})

test('a CRM fix that breaks more than it repairs is thrown away', async () => {
  const first = crmWith('Name', 'Age', 'City')
  const form = siteAsking('Name', 'Age', 'City')
  // The website can't be repaired either, so each round ends worse than it began.
  const round = [say(crm), say(form)]
  queue.main!.push(say(first), say(form), ...round, ...round, ...round, say(noProblems), ...round)
  expect(await run()).toEqual({ draft: first, site: form, leftOver: ['Members have no phone'] })
  expect(told('fixed')).toEqual([])
})

test('what cannot be fixed is left over for the owner, after a fixed number of tries', async () => {
  const broken = siteAsking('Name', 'Age')
  queue.main!.push(say(crm), say(broken), say(broken), say(broken), say(broken), say(noProblems), say(broken))
  expect((await run()).leftOver).toEqual(['The form asks for Age, which the CRM does not have'])
  expect(asked()).toEqual(['crm', 'website', 'website', 'website', 'website', 'review', 'website'])
})

test('the review counts only when it quotes the description', async () => {
  const about = (quote: string, problem: string) => ({ where: 'website', problem, fix: 'Change it', quote })
  const better = { ...site, title: 'Gym in Pune' }
  queue.main!.push(
    say(crm),
    say(site),
    say({
      problems: [
        about('Show our five star reviews', 'There are no reviews'),
        about('free trial class', 'Too short to prove anything'),
        about('ask for a "free trial class", THEN join!', 'The free trial is hard to find'),
      ],
    }),
    say(better),
  )
  expect((await run()).site).toEqual(better)
  expect(told('found')).toEqual(['The free trial is hard to find'])
  expect(told('fixed')).toEqual(['Changed after the review: The free trial is hard to find'])
  expect(seen[3]!.asked).toBe('website')
  expect(seen[3]!.body).not.toContain('There are no reviews')
})

test('a review with only invented quotes changes nothing', async () => {
  queue.main!.push(say(crm), say(site), say({ problems: [{ where: 'crm', problem: 'x', fix: 'y', quote: 'We also sell protein shakes' }] }))
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
  expect(seen).toHaveLength(3)
})

test('at most 5 review problems are used', async () => {
  const problems = [1, 2, 3, 4, 5, 6].map((n) => ({ where: 'website', problem: `Problem ${n}`, fix: 'Change it', quote: 'We run a gym in Pune' }))
  queue.main!.push(say(crm), say(site), say({ problems }), say(site))
  await run()
  expect(told('found')).toHaveLength(5)
})

test('a change after the review that breaks a form is repaired, or thrown away', async () => {
  const review = say({ problems: [{ where: 'website', problem: 'No phone', fix: 'Ask for it', quote: 'I want phone numbers on the website' }] })
  queue.main!.push(say(crm), say(siteAsking('Name')), review, say(siteAsking('Name', 'Mobile')))
  expect(await run()).toEqual({ draft: crm, site: siteAsking('Name'), leftOver: [] })
})

test('a review or a fix that cannot be read does not lose the work', async () => {
  const junk = [1, 2, 3, 4].map(() => say('junk'))
  queue.main!.push(say(crm), say(siteAsking('Name', 'Age')), ...junk, say(site), ...junk)
  expect(await run()).toEqual({ draft: crm, site, leftOver: [] })
})

test('when the AI says to wait, the owner is told and the same AI is asked again', async () => {
  queue.main!.push(say(crm), tooMany('0.02'), tooMany('0.02'), say(site), say(noProblems))
  expect((await run()).leftOver).toEqual([])
  expect(told('waiting')).toEqual(['The AI is busy. Trying again in 1 second', 'The AI is busy. Trying again in 1 second'])
  expect(seen.map((s) => s.who)).toEqual(['main', 'main', 'main', 'main', 'main'])
})

test('the backup takes over when the main AI still refuses after several waits', async () => {
  queue.main!.push(...[1, 2, 3, 4, 5].map(() => tooMany('0')))
  queue.backup!.push(say(crm), say(site), say(noProblems))
  expect((await run()).draft).toEqual(crm)
  expect(told('waiting')).toHaveLength(4)
  expect(seen.map((s) => s.who).join()).toBe('main,main,main,main,main,backup,backup,backup')
})

test('the backup takes over at once when the main AI is down', async () => {
  queue.main!.push({ status: 503, body: {} })
  queue.backup!.push(say(crm), say(site), say(noProblems))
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
