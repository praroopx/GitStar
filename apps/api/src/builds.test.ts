import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import coaching from '../test/coaching.json' with { type: 'json' }
import { type Person, person } from '../test/people.ts'
import { resetKeyPool } from './ai.ts'
import { app } from './app.ts'
import * as builder from './build.ts'
import { pool } from './db.ts'

const { description, crm: draft, site } = coaching
const answers: Record<string, unknown> = { crm: draft, website: site, review: { problems: [] } }

// Plays the AI. While `gate` is closed it answers nobody, like a slow one.
let aiStatus = 200
let nonsense = false
let gate = Promise.resolve()
const ai = Bun.serve({
  port: 0,
  async fetch(request) {
    const { response_format } = (await request.json()) as any
    await gate
    const content = nonsense ? 'nonsense' : JSON.stringify(answers[response_format.json_schema.name])
    return Response.json({ choices: [{ message: { content } }] }, { status: aiStatus })
  },
})
function closeGate() {
  const { promise, resolve } = Promise.withResolvers<void>()
  gate = promise
  return resolve
}

const before = { ...process.env }
const logs = [spyOn(console, 'error').mockImplementation(() => {}), spyOn(console, 'warn').mockImplementation(() => {})]
beforeEach(() => {
  resetKeyPool()
  // The real .env can hold these, and a test must never ask a real AI.
  for (const key of ['LLM_API_KEYS', 'LLM_BACKUP_API_KEY', 'LLM_BACKUP_API_KEYS', 'DECIDER_API_KEY']) delete process.env[key]
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${ai.port}/`, LLM_API_KEY: 'test', LLM_MODEL: 'test' })
  aiStatus = 200
  nonsense = false
  gate = Promise.resolve()
  for (const log of logs) log.mockClear()
})
afterAll(() => {
  ai.stop(true)
  for (const log of logs) log.mockRestore()
  for (const key of Object.keys(process.env)) if (/^(LLM|DECIDER)_/.test(key)) delete process.env[key]
  for (const [key, value] of Object.entries(before)) if (/^(LLM|DECIDER)_/.test(key)) process.env[key] = value
})

const start = (who: Person) => who.call('POST', 'builds', { description })
async function finished(who: Person, id: string) {
  for (;;) {
    const { status, body } = await who.call('GET', `builds/${id}`)
    expect(status).toBe(200)
    if (body.status !== 'working') return body
    await Bun.sleep(5)
  }
}
async function startAndFinish(who: Person) {
  const started = await start(who)
  expect(started.status).toBe(202)
  return finished(who, started.body.id)
}
const designsUsed = async (who: Person) => (await pool.query('select 1 from ai_requests where user_id = $1', [who.id])).rowCount

test('the answer comes at once, the work goes on after it, and the result is kept', async () => {
  const open = closeGate()
  const owner = await person()
  expect(await owner.call('GET', 'builds')).toEqual({ status: 200, body: null })
  const started = await owner.call('POST', 'builds', { description: `  ${description}\n` })
  expect(started).toEqual({ status: 202, body: { id: expect.any(String) } })

  const { id } = started.body
  const working = (await owner.call('GET', `builds/${id}`)).body
  expect(working).toEqual({ id, status: 'working', description, createdAt: expect.any(String), steps: expect.any(Array) })
  expect((await owner.call('GET', 'builds')).body).toMatchObject({ id, status: 'working' })

  open()
  const done = await finished(owner, id)
  expect(done).toEqual({ ...working, status: 'done', steps: expect.any(Array), draft, site, leftOver: [] })
  expect(done.steps[0]).toEqual({ kind: 'doing', text: 'Reading your description and planning the CRM', at: expect.any(String) })
  expect(done.steps.at(-1).text).toBe('Finished. All checks passed')
  expect((await owner.call('GET', 'builds')).body).toEqual(done)
})

test('steps are kept in order, also when they arrive at the same moment', async () => {
  const texts = Array.from({ length: 40 }, (_, i) => `Step ${i}`)
  const build = spyOn(builder, 'build').mockImplementation(async (_, onStep) => {
    for (const text of texts) void onStep({ kind: 'doing', text, at: new Date().toISOString() })
    return { draft, site, leftOver: ['One thing'] } as any
  })
  try {
    const result = await startAndFinish(await person())
    expect(result.steps.map((s: any) => s.text)).toEqual(texts)
    expect(result.leftOver).toEqual(['One thing'])
  } finally {
    build.mockRestore()
  }
})

test('one build at a time, also with two starts at the same moment', async () => {
  const open = closeGate()
  const owner = await person()
  const both = await Promise.all([start(owner), start(owner)])
  expect(both.map((r) => r.status).sort()).toEqual([202, 409])
  const { id } = both.find((r) => r.status === 202)!.body
  expect(both.find((r) => r.status === 409)!.body).toEqual({ id, message: expect.any(String) })
  expect((await start(owner)).body.id).toBe(id)
  expect(await designsUsed(owner)).toBe(1)

  const other = await start(await person())
  expect(other.status).toBe(202)
  open()
  await finished(owner, id)
  await startAndFinish(owner)
})

test('a build counts as one of the ten designs a day', async () => {
  const owner = await person()
  await pool.query('insert into ai_requests (user_id) select $1 from generate_series(1, 9)', [owner.id])
  const open = closeGate()
  const tenth = await start(owner)
  expect(tenth.status).toBe(202)
  // The running one is more useful to know about than the limit.
  expect(await start(owner)).toMatchObject({ status: 409, body: { id: tenth.body.id } })
  open()
  await finished(owner, tenth.body.id)
  const refused = await start(owner)
  expect(refused.status).toBe(429)
  expect(await owner.call('POST', 'crm/draft', { description: 'gym' })).toEqual(refused)
  expect((await owner.call('GET', 'builds')).body.id).toBe(tenth.body.id)
})

test('a busy AI fails the build kindly and does not use up a design', async () => {
  const owner = await person()
  aiStatus = 503
  const failed = await startAndFinish(owner)
  expect(failed).toMatchObject({ status: 'failed', message: expect.stringContaining('AI is busy') })
  expect(failed).not.toHaveProperty('draft')
  expect(await designsUsed(owner)).toBe(0)
  aiStatus = 200
  resetKeyPool()
  expect((await startAndFinish(owner)).status).toBe('done')
})

test('an AI that makes no sense fails the build with other advice, and uses up a design', async () => {
  const owner = await person()
  nonsense = true
  expect(await startAndFinish(owner)).toMatchObject({ status: 'failed', message: expect.stringContaining('Try adding') })
  expect(await designsUsed(owner)).toBe(1)
})

test('any other error, also while saving the result, fails the build and is logged without the description', async () => {
  const owner = await person()
  const build = spyOn(builder, 'build').mockImplementationOnce(async () => {
    throw Object.assign(new Error('boom'), { detail: description })
  })
  try {
    const first = await startAndFinish(owner)
    expect(first).toMatchObject({ status: 'failed', message: 'Something went wrong while building. Please try again.' })
    // Postgres can't store this character.
    build.mockImplementationOnce(async () => ({ draft, site, leftOver: ['\0'] }) as any)
    expect((await startAndFinish(owner)).message).toBe(first.message)
  } finally {
    build.mockRestore()
  }
  const logged = logs.flatMap((log) => log.mock.calls.flat()).map((part) => Bun.inspect(part)).join('\n')
  expect(logged).toContain('boom')
  expect(logged).not.toContain(description.slice(0, 40))
})

test('a build that was cut off by a restart is failed, and running ones are left alone', async () => {
  const open = closeGate()
  const [cutOff, busy] = [await person(), await person()]
  const running = (await start(busy)).body.id
  // What a stopped API leaves behind.
  const { rows } = await pool.query(`insert into builds (user_id, description) values ($1, 'A gym in Pune with many people') returning id`, [cutOff.id])

  expect((await busy.call('GET', `builds/${running}`)).body.status).toBe('working')
  // Anyone's next request cleans up for everyone.
  expect((await pool.query('select status from builds where id = $1', [rows[0].id])).rows).toEqual([{ status: 'failed' }])
  expect((await cutOff.call('GET', 'builds')).body).toMatchObject({ id: rows[0].id, status: 'failed', message: expect.stringContaining('interrupted') })
  expect((await start(cutOff)).status).toBe(202)
  open()
  expect((await finished(busy, running)).status).toBe('done')
  await finished(cutOff, (await cutOff.call('GET', 'builds')).body.id)
})

test('only the person who started a build can see it', async () => {
  const [owner, stranger] = [await person(), await person()]
  const { id } = await startAndFinish(owner)
  const unknown = await stranger.call('GET', `builds/${crypto.randomUUID()}`)
  expect(unknown.status).toBe(404)
  expect(await stranger.call('GET', `builds/${id}`)).toEqual(unknown)
  expect(await owner.call('GET', 'builds/nope')).toEqual(unknown)
  expect((await stranger.call('GET', 'builds')).body).toBeNull()
})

test('descriptions have 20 to 10,000 characters', async () => {
  const owner = await person()
  for (const wrong of [` ${'x'.repeat(19)} `, 'x'.repeat(10_001), '\0'.repeat(30), 5, undefined]) {
    expect((await owner.call('POST', 'builds', { description: wrong })).status).toBe(400)
  }
  expect((await owner.call('POST', 'builds', { description: 'x'.repeat(70_000) })).status).toBe(413)
  expect(await designsUsed(owner)).toBe(0)
  for (const right of ['x'.repeat(20), ` ${'ज'.repeat(10_000)} `, `${'x'.repeat(20)}\0\ud83d`]) {
    const started = await owner.call('POST', 'builds', { description: right })
    expect(started.status).toBe(202)
    await finished(owner, started.body.id)
  }
})

test('signed out people get nothing', async () => {
  for (const [method, path] of [['POST', 'builds'], ['GET', 'builds'], ['GET', `builds/${crypto.randomUUID()}`]] as const) {
    expect([path, (await app.request(`/api/${path}`, { method })).status]).toEqual([path, 401])
  }
})
