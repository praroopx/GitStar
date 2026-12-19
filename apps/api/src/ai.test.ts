import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { draftCrm, waitSeconds } from './ai.ts'

// A small local server plays both AIs. Each gets a queue of answers.
type Answer = { status: number; body: unknown }
const queue: Record<string, Answer[]> = { main: [], backup: [] }
const seen: { who: string; body: string; key: string | null }[] = []
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const who = new URL(request.url).pathname.split('/')[1]!
    seen.push({ who, body: await request.text(), key: request.headers.get('authorization') })
    const next = queue[who]!.shift()
    return next ? Response.json(next.body, { status: next.status }) : new Response('no answer queued', { status: 500 })
  },
})
const before = { ...process.env }
const logs = [spyOn(console, 'error').mockImplementation(() => {}), spyOn(console, 'warn').mockImplementation(() => {})]

const say = (content: unknown): Answer => ({ status: 200, body: { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } })
const good = { name: 'Gym', objects: [{ name: 'Member', plural: 'Members', fields: [{ name: 'Name', type: 'text', options: [] }], stages: [], samples: [] }] }
const bad = { ...good, objects: [] }

beforeEach(() => {
  seen.length = queue.main!.length = queue.backup!.length = 0
  for (const log of logs) log.mockClear()
  for (const [prefix, who] of [['LLM_', 'main'], ['LLM_BACKUP_', 'backup']] as const) {
    process.env[`${prefix}BASE_URL`] = `http://127.0.0.1:${server.port}/${who}/`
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

test('a good answer is returned', async () => {
  queue.main!.push(say(good))
  expect((await draftCrm('I run a gym')).name).toBe('Gym')
  expect(seen.map((s) => s.who)).toEqual(['main'])
  expect(seen[0]!.body).toContain('I run a gym')
  expect(seen[0]!.key).toBe('Bearer secret-main')
})

test('a broken answer is sent back once with what was wrong', async () => {
  queue.main!.push(say(bad), say(good))
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen).toHaveLength(2)
  expect(seen[1]!.body).toContain('objects')
  expect(JSON.parse(seen[1]!.body).messages).toHaveLength(4)
})

test('two broken answers mean the text was unclear, without asking the backup', async () => {
  queue.main!.push(say('not json'), { status: 400, body: { error: { code: 'json_validate_failed', message: 'Failed to generate JSON' } } })
  await expect(draftCrm('???')).rejects.toMatchObject({ reason: 'unclear' })
  expect(seen.map((s) => s.who)).toEqual(['main', 'main'])
})

test('the backup answers when the main AI is busy, down or refuses the key', async () => {
  for (const status of [429, 503, 401]) {
    queue.main!.push({ status, body: {} })
    queue.backup!.push(say(good))
    expect((await draftCrm('gym')).name).toBe('Gym')
  }
  expect(seen.map((s) => s.who)).toEqual(['main', 'backup', 'main', 'backup', 'main', 'backup'])
})

test('both failing means busy, and no log or error shows a key', async () => {
  queue.main!.push({ status: 401, body: { error: 'bad key secret-main' } })
  process.env.LLM_BACKUP_BASE_URL = 'http://127.0.0.1:1/'
  const error = await draftCrm('gym').catch((e) => e)
  expect(error).toMatchObject({ reason: 'busy' })
  const printed = JSON.stringify([error.message, String(error.cause), logs.map((l) => l.mock.calls)])
  expect(printed).not.toContain('secret-')
  expect(logs.some((l) => l.mock.calls.length > 0)).toBe(true)
})

test('it works without a backup', async () => {
  delete process.env.LLM_BACKUP_API_KEY
  queue.main!.push({ status: 503, body: {} })
  await expect(draftCrm('gym')).rejects.toMatchObject({ reason: 'busy' })
  expect(seen).toHaveLength(1)
})

test('a wait is at most 60 seconds, and a guess when the AI does not say', () => {
  expect(['7', '2.5', '3000', null, 'Fri, 19 Dec 2026 10:00:00 GMT', '-1'].map(waitSeconds)).toEqual([7, 2.5, 60, 20, 20, 20])
})
