import { afterAll, beforeEach, expect, setSystemTime, spyOn, test } from 'bun:test'
import { resetKeyPool } from '../src/ai.ts'
import { app } from '../src/app.ts'
import { match, perform, sweep } from '../src/automate.ts'
import type { Blueprint, CrmRecord } from '../src/blueprint.ts'
import { pool } from '../src/db.ts'
import { forgetGuests } from '../src/start.ts'
import { templates } from '../src/templates.ts'
import coaching from './coaching.json' with { type: 'json' }
import { draft, invite, type Person, person, personWithCrm, post } from './people.ts'

// A small local server plays the AI: it always has one change to offer.
let aiStatus = 200
const ai = Bun.serve({
  port: 0,
  async fetch(request) {
    const { response_format } = (await request.json()) as any
    const answers: Record<string, unknown> = { changes: { changes: [{ type: 'addField', list: 'Appointments', name: 'Notes', fieldType: 'text', options: [] }], cannot: [] }, crm: draft }
    return Response.json({ choices: [{ message: { content: JSON.stringify(answers[response_format.json_schema.name]) } }] }, { status: aiStatus })
  },
})
const before = { ...process.env }
const isSetting = (key: string) => /^(LLM|DECIDER)_/.test(key)
const quiet = [spyOn(console, 'error').mockImplementation(() => {}), spyOn(console, 'warn').mockImplementation(() => {})]
beforeEach(async () => {
  resetKeyPool()
  aiStatus = 200
  setSystemTime()
  for (const key of Object.keys(process.env)) if (isSetting(key)) delete process.env[key]
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${ai.port}/`, LLM_API_KEY: 'test', LLM_MODEL: 'test' })
  await pool.query('delete from demos')
  await pool.query('delete from ai_requests where guest')
})
afterAll(() => {
  ai.stop(true)
  setSystemTime()
  for (const log of quiet) log.mockRestore()
  for (const key of Object.keys(process.env)) if (isSetting(key)) delete process.env[key]
  for (const [key, value] of Object.entries(before)) if (isSetting(key)) process.env[key] = value
})

let visitors = 0
const newAddress = () => `198.19.${Math.floor(++visitors / 250)}.${visitors % 250}`
const ask = (template: unknown, headers: Record<string, string> = {}) =>
  app.request('/api/demo', { method: 'POST', headers: { 'x-forwarded-for': newAddress(), ...headers }, body: JSON.stringify({ template }) })

async function guest(template = 'salon') {
  const response = await ask(template)
  expect(response.status).toBe(201)
  const { id: crm } = (await response.json()) as { id: string }
  const cookie = response.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const call: Person['call'] = async (method, path, body) => {
    const answer = await app.request(`/api/${path}`, { method, headers: { cookie, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) })
    const text = await answer.text()
    return { status: answer.status, body: text ? JSON.parse(text) : undefined }
  }
  const { user } = (await call('GET', 'auth/get-session')).body
  return { id: user.id as string, email: user.email as string, name: user.name as string, crm, cookie, call, response }
}

test('one press gives a visitor a CRM and signs them in as a guest', async () => {
  const one = await guest()
  expect([one.name, one.email]).toEqual(['Guest', expect.stringMatching(/^guest-[0-9a-f-]{36}@demo\.invalid$/)])
  // The cookie is the one a normal sign-in gives.
  const flags = (response: Response) => response.headers.getSetCookie().map((c) => c.replace(/=[^;]*/, ''))
  const { email } = await person()
  const normal = await app.request('/api/auth/sign-in/email', { method: 'POST', headers: { 'content-type': 'application/json', origin: process.env.BETTER_AUTH_URL!, 'x-forwarded-for': newAddress() }, body: JSON.stringify({ email, password: 'correct horse battery' }) })
  expect(flags(one.response)).toEqual(flags(normal))

  const { body } = await one.call('GET', `crm/${one.crm}`)
  expect([body.name, body.role, body.people]).toEqual(['Naya Look CRM', 'owner', [{ id: one.id, name: 'Guest' }]])
  expect((await one.call('GET', `crm/${one.crm}/site`)).body).toMatchObject({ published: true, site: { title: 'Naya Look Salon' } })
  expect(post.mock.calls.filter(([mail]) => mail.to === one.email)).toEqual([])
  // Each demo is on its own.
  const two = await guest()
  expect((await two.call('GET', `crm/${one.crm}`)).status).toBe(404)
})

test.each(templates)('the demo of $id has its leads and its rules, which did what they say', async ({ id, draft }) => {
  const visitor = await guest(id)
  const { objects } = (await visitor.call('GET', `crm/${visitor.crm}`)).body.blueprint as Blueprint
  const leads = new Map<string, CrmRecord>()
  for (const [i, object] of objects.entries()) {
    const { body } = await visitor.call('GET', `crm/${visitor.crm}/records?object=${object.id}`)
    expect(body).toHaveLength(draft.objects[i]!.samples.length)
    for (const lead of body) leads.set(lead.id, lead)
  }
  const { rules, runs } = (await visitor.call('GET', `crm/${visitor.crm}/automations`)).body
  expect(rules).toHaveLength(3)
  for (const rule of rules) {
    expect(rule.problem).toBeUndefined()
    expect(rule.action).toEqual({ type: 'assign', fieldId: expect.any(String), userId: visitor.id })
    const { stages } = objects.find((o) => o.id === rule.objectId)!
    const did = runs.filter((run: any) => run.ruleId === rule.id)
    expect(did.length).toBeGreaterThan(0)
    for (const { recordId, status, message, name, at } of did) {
      const lead = leads.get(recordId)!
      expect([status, message, name]).toEqual(['done', 'Given to Guest', expect.any(String)])
      expect(lead.data[rule.action.fieldId]).toBe(visitor.id)
      expect(lead.stageId).toBe(rule.trigger.stageId ?? stages[0]!.id)
      expect(Date.parse(at)).toBeLessThan(Date.now())
    }
  }
  const times = runs.map((run: any) => Date.parse(run.at))
  expect(times).toEqual([...times].sort((a, b) => b - a))

  // The worker finds nothing to do for leads that were there from the start, and does it for the next one.
  const work = async () => {
    for (const { id } of (await pool.query<{ id: string }>('select id from events where workspace_id = $1 order by id', [visitor.crm])).rows) await match(id)
    await sweep()
    while (await perform({ email: async () => {}, call: async () => {} }));
  }
  await work()
  expect((await visitor.call('GET', `crm/${visitor.crm}/automations`)).body.runs).toEqual(runs)
  const rule = rules.find((r: any) => r.trigger.type === 'created')
  const list = objects.find((o) => o.id === rule.objectId)!
  await visitor.call('POST', `crm/${visitor.crm}/records`, { objectId: list.id, stageId: list.stages[0]!.id, data: { [list.fields[0]!.id]: 'Asha' } })
  await work()
  expect((await visitor.call('GET', `crm/${visitor.crm}/automations`)).body.runs[0]).toMatchObject({ name: 'Asha', message: 'Given to Guest' })
})

test('a guest who opens another shop keeps the first one', async () => {
  const visitor = await guest('gym')
  const second = await ask('clinic', { cookie: visitor.cookie })
  expect([second.status, second.headers.getSetCookie()]).toEqual([201, []])
  const { id } = (await second.json()) as { id: string }
  expect((await visitor.call('GET', 'crm')).body.map((one: any) => one.id).sort()).toEqual([id, visitor.crm].sort())
  // Not when that guest is almost a day old, because the new demo would be deleted with it.
  await pool.query(`update "user" set "createdAt" = now() - interval '13 hours' where id = $1`, [visitor.id])
  expect((await ask('clinic', { cookie: visitor.cookie })).headers.getSetCookie().length).toBeGreaterThan(0)
})

test('someone with an account of their own stays signed in, and gets no demo', async () => {
  const owner = await person()
  const refused = await ask('clinic', { cookie: owner.cookie })
  expect([refused.status, refused.headers.getSetCookie(), await refused.json()]).toEqual([409, [], { message: expect.stringContaining('signed in') }])
  expect((await owner.call('GET', 'crm')).body).toEqual([])
})

test('a guest has room to try things, but not to fill the disk', async () => {
  const visitor = await guest('gym')
  const more = () => visitor.call('POST', 'crm/from-template', { id: crypto.randomUUID(), template: 'gym' })
  const answers = await Promise.all(Array.from({ length: 6 }, more))
  expect(answers.map((r) => r.status).sort()).toEqual([201, 201, 201, 201, 409, 409])
  expect((await visitor.call('POST', 'crm', { id: crypto.randomUUID(), draft })).status).toBe(409)

  const [list] = ((await visitor.call('GET', `crm/${visitor.crm}`)).body.blueprint as Blueprint).objects
  const lead = { objectId: list!.id, stageId: list!.stages[0]!.id, data: { [list!.fields[0]!.id]: 'Asha' } }
  await pool.query('insert into records (workspace_id, object_id, stage_id, data) select $1, $2, $3, $4 from generate_series(1, 480)', [visitor.crm, lead.objectId, lead.stageId, lead.data])
  expect((await visitor.call('POST', `crm/${visitor.crm}/records`, lead)).status).toBe(201)
  await pool.query('insert into records (workspace_id, object_id, stage_id, data) select $1, $2, $3, $4 from generate_series(1, 20)', [visitor.crm, lead.objectId, lead.stageId, lead.data])
  expect(await visitor.call('POST', `crm/${visitor.crm}/records`, lead)).toEqual({ status: 409, body: { message: expect.stringContaining('demo') } })
})

test('a guest cannot make our server call another address', async () => {
  const visitor = await guest('gym')
  const [list] = ((await visitor.call('GET', `crm/${visitor.crm}`)).body.blueprint as Blueprint).objects
  const rule = { objectId: list!.id, trigger: { type: 'created' }, action: { type: 'call', url: 'https://example.com/leads' } }
  expect(await visitor.call('POST', `crm/${visitor.crm}/automations`, rule)).toEqual({ status: 403, body: { message: expect.stringContaining('demo') } })
})

test('a guest can make an invite link, but sends no email', async () => {
  const visitor = await guest()
  expect(await visitor.call('POST', `crm/${visitor.crm}/invites`, { role: 'member', emails: ['someone@example.com'] })).toEqual({ status: 403, body: { message: expect.stringContaining('demo') } })
  await invite(visitor, 'member')
})

test('a guest cannot use up an invite that was meant for a person with an account', async () => {
  const [visitor, owner, friend] = [await guest(), await personWithCrm(), await person()]
  const link = await invite(owner, 'member')
  expect(await visitor.call('POST', `join/${link}`)).toEqual({ status: 403, body: { message: expect.stringContaining('account') } })
  expect((await friend.call('POST', `join/${link}`)).status).toBe(200)
})

test('a guest cannot put their own text online, and not bring a website back', async () => {
  const one = await guest()
  const own = crypto.randomUUID()
  expect((await one.call('POST', 'crm', { id: own, draft: coaching.crm, site: { ...coaching.site, title: 'Your Bank' } })).status).toBe(201)
  expect(await one.call('PATCH', `crm/${own}/site`, { published: true })).toEqual({ status: 403, body: { message: expect.stringContaining('Make an account') } })
  expect((await one.call('GET', `crm/${own}/site`)).body.published).toBe(false)
  expect((await one.call('PATCH', `crm/${one.crm}/site`, { published: false })).status).toBe(204)
  expect((await one.call('PATCH', `crm/${one.crm}/site`, { published: true })).status).toBe(403)
})

test('a demo that does not exist, or that another website asks for, is refused', async () => {
  for (const template of ['bank', '', null, 7]) expect([template, (await ask(template)).status]).toEqual([template, 404])
  // It would sign the visitor out of their own account.
  for (const origin of ['https://evil.example', 'null']) expect((await ask('gym', { origin })).status).toBe(403)
  expect((await ask('gym', { origin: new URL(process.env.BETTER_AUTH_URL!).origin })).status).toBe(201)
})

test('five demos an hour for one address, and 300 a day for all', async () => {
  const address = { 'x-forwarded-for': '203.0.113.77' }
  for (let i = 0; i < 5; i++) expect((await ask('clinic', address)).status).toBe(201)
  const refused = await ask('clinic', address)
  expect([refused.status, await refused.json()]).toEqual([429, { message: expect.any(String) }])
  expect((await ask('clinic')).status).toBe(201)
  setSystemTime(Date.now() + 61 * 60_000)
  expect((await ask('clinic', address)).status).toBe(201)
  setSystemTime()

  await pool.query('delete from demos')
  await pool.query('insert into demos select from generate_series(1, 298)')
  const last = await Promise.all(Array.from({ length: 4 }, () => ask('clinic')))
  expect(last.map((r) => r.status).sort()).toEqual([201, 201, 429, 429])
  await pool.query(`update demos set created_at = now() - interval '25 hours'`)
  expect((await ask('clinic')).status).toBe(201)
})

test('nobody can sign up or change their address to look like a guest', async () => {
  const signUp = async (email: string) => {
    const response = await app.request('/api/auth/sign-up/email', { method: 'POST', headers: { 'content-type': 'application/json', origin: process.env.BETTER_AUTH_URL!, 'x-forwarded-for': newAddress() }, body: JSON.stringify({ name: 'Guest', email, password: 'correct horse battery' }) })
    return { status: response.status, body: (await response.json()) as { message: string } }
  }
  const wrong = await signUp('nonsense')
  expect(wrong.status).toBe(400)
  for (const email of ['guest-1@demo.invalid', 'Me@DEMO.Invalid']) expect(await signUp(email)).toEqual(wrong)
  expect((await signUp(`${crypto.randomUUID()}@demo.invalid.example`)).status).toBe(200)
  expect((await pool.query(`select 1 from "user" where email in ('guest-1@demo.invalid', 'me@demo.invalid')`)).rowCount).toBe(0)
  expect((await (await person()).call('POST', 'auth/change-email', { newEmail: 'guest-2@demo.invalid' })).status).toBeGreaterThanOrEqual(400)
})

const type = (who: { call: Person['call']; crm: string }) => who.call('POST', `crm/${who.crm}/changes/draft`, { text: 'add notes' })
const describe = (who: { call: Person['call'] }) => who.call('POST', 'crm/draft', { description: 'I run a salon' })

test('a guest may ask the AI three times, whatever for, and a busy AI does not count', async () => {
  const visitor = await guest()
  aiStatus = 503
  expect((await type(visitor)).status).toBe(503)
  aiStatus = 200
  resetKeyPool()
  expect((await type(visitor)).status).toBe(200)
  expect((await describe(visitor)).status).toBe(200)
  expect((await type(visitor)).status).toBe(200)
  for (const again of [await type(visitor), await describe(visitor), await visitor.call('POST', 'builds', { description: 'I run a small salon in Jaipur' })]) {
    expect(again).toEqual({ status: 429, body: { message: expect.stringContaining('demo') } })
  }
  expect((await type(await guest())).status).toBe(200)
})

test('all guests together may ask 40 times a day, also after they are deleted, and others do not notice', async () => {
  const visitors = await Promise.all([guest(), guest(), guest()])
  await pool.query(`insert into ai_requests (guest, created_at) select true, now() - interval '25 hours' from generate_series(1, 9)`)
  await pool.query('insert into ai_requests (guest) select true from generate_series(1, 36)')
  await pool.query('insert into ai_requests (user_id, guest) values ($1, true)', [visitors[0].id])
  await pool.query(`update "user" set "createdAt" = now() - interval '25 hours' where id = $1`, [visitors[0].id])
  await forgetGuests()
  const answers = await Promise.all([type(visitors[1]), type(visitors[1]), type(visitors[2]), type(visitors[2])])
  expect(answers.map((r) => r.status).sort()).toEqual([200, 200, 200, 429])
  expect((await describe(await person())).status).toBe(200)
})

test('a guest gets no email, and teammates with an account do', async () => {
  const visitor = await guest('salon')
  const [list] = ((await visitor.call('GET', `crm/${visitor.crm}`)).body.blueprint as Blueprint).objects
  const asha = await person()
  await asha.call('POST', `join/${await invite(visitor, 'member')}`)
  for (const userId of [visitor.id, asha.id]) expect((await visitor.call('POST', `crm/${visitor.crm}/automations`, { objectId: list!.id, trigger: { type: 'created' }, action: { type: 'email', userId } })).status).toBe(201)
  await pool.query('delete from events where workspace_id = $1', [visitor.crm])
  await visitor.call('POST', `crm/${visitor.crm}/records`, { objectId: list!.id, stageId: list!.stages[0]!.id, data: { [list!.fields[0]!.id]: 'Meena' } })
  for (const { id } of (await pool.query<{ id: string }>('select id from events where workspace_id = $1', [visitor.crm])).rows) await match(id)
  const emails: string[] = []
  while (await perform({ email: async ({ to }) => void emails.push(to), call: async () => {} }));
  expect(emails).toEqual([asha.email])
  const { runs } = (await visitor.call('GET', `crm/${visitor.crm}/automations`)).body
  expect(runs.slice(0, 3).map((run: any) => [run.status, run.message])).toContainEqual(['skipped', 'Guests get no email'])
})

test('after a day a guest is gone, with the CRMs that nobody else owns', async () => {
  const [old, kept, young] = [await guest(), await guest('gym'), await guest()]
  const owner = await personWithCrm()
  const friend = await person()
  // A real owner in a guest's CRM, and a real member who is not an owner
  await friend.call('POST', `join/${await invite(kept, 'member')}`)
  expect((await kept.call('PATCH', `crm/${kept.crm}/members/${friend.id}`, { role: 'owner' })).status).toBe(204)
  await friend.call('POST', `join/${await invite(old, 'member')}`)
  await old.call('POST', `crm/${old.crm}/template`, { name: 'Mine' })
  const { slug } = (await old.call('GET', `crm/${old.crm}/site`)).body

  await forgetGuests()
  expect((await old.call('GET', `crm/${old.crm}`)).status).toBe(200)
  await pool.query(`update "user" set "createdAt" = now() - interval '25 hours' where id = any($1)`, [[old.id, kept.id, owner.id]])
  await forgetGuests()

  for (const { call } of [old, kept]) expect((await call('GET', 'crm')).status).toBe(401)
  expect((await app.request(`/api/site/${slug}`)).status).toBe(404)
  // Only the CRM with a real owner is left, with everything in it.
  expect((await friend.call('GET', 'crm')).body).toEqual([expect.objectContaining({ id: kept.crm, role: 'owner' })])
  const { objects } = (await friend.call('GET', `crm/${kept.crm}`)).body.blueprint as Blueprint
  expect((await friend.call('GET', `crm/${kept.crm}/records?object=${objects[0]!.id}`)).body).toHaveLength(10)
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.members.map((m: any) => m.id)).toEqual([owner.id])
  expect(await owner.list()).toHaveLength(2)
  expect((await young.call('GET', `crm/${young.crm}`)).status).toBe(200)
  // Coming back with the old cookie simply starts a new demo.
  expect((await ask('salon', { cookie: old.cookie })).status).toBe(201)
})
