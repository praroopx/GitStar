import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { draftCrm, parseKeys, resetKeyPool } from './ai.ts'

// A small local server plays both AIs. Each gets a queue of answers.
type Answer = { status: number; body: unknown; headers?: Record<string, string> }
const queue: Record<string, Answer[]> = { main: [], backup: [] }
const seen: { who: string; body: string; key: string | null }[] = []
const server = Bun.serve({
  port: 0,
  async fetch(request) {
    const who = new URL(request.url).pathname.split('/')[1]!
    seen.push({ who, body: await request.text(), key: request.headers.get('authorization') })
    const next = queue[who]!.shift()
    return next
      ? Response.json(next.body, { status: next.status, headers: next.headers })
      : new Response('no answer queued', { status: 500 })
  },
})
const before = { ...process.env }
const logs = [spyOn(console, 'error').mockImplementation(() => {}), spyOn(console, 'warn').mockImplementation(() => {})]

const say = (content: unknown): Answer => ({ status: 200, body: { choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] } })
const good = { name: 'Gym', objects: [{ name: 'Member', plural: 'Members', fields: [{ name: 'Name', type: 'text', options: [] }], stages: [], samples: [] }] }
const bad = { ...good, objects: [] }

beforeEach(() => {
  resetKeyPool()
  seen.length = queue.main!.length = queue.backup!.length = 0
  for (const log of logs) log.mockClear()
  delete process.env.LLM_API_KEYS
  delete process.env.LLM_BACKUP_API_KEYS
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
    resetKeyPool()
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

test('parseKeys trims, drops blanks, deduplicates, and prefers LLM_API_KEYS', () => {
  process.env.LLM_API_KEY = 'fallback-key'
  process.env.LLM_API_KEYS = ' key-a , key-b, , key-a ,  '
  expect(parseKeys('LLM_')).toEqual(['key-a', 'key-b'])

  process.env.LLM_API_KEYS = ' ,  '
  expect(parseKeys('LLM_')).toEqual(['fallback-key'])

  delete process.env.LLM_API_KEYS
  expect(parseKeys('LLM_')).toEqual(['fallback-key'])
})

test('multiple keys rotate round-robin and wrap around', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2,secret-3,secret-4,secret-5'
  for (let i = 0; i < 6; i++) queue.main!.push(say(good))
  for (let i = 0; i < 6; i++) expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen.map((s) => s.key)).toEqual([
    'Bearer secret-1',
    'Bearer secret-2',
    'Bearer secret-3',
    'Bearer secret-4',
    'Bearer secret-5',
    'Bearer secret-1',
  ])
})

test('a 429 rotates immediately and skips the cooled-down key', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2,secret-3'
  queue.main!.push({ status: 429, body: {}, headers: { 'retry-after': '60' } }, say(good), say(good), say(good))
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect((await draftCrm('gym')).name).toBe('Gym')
  // Call 1: key-1 (429) -> key-2 (200). Call 2: key-3 (200). Call 3: skips cooled key-1 -> key-2 (200).
  expect(seen.map((s) => s.key)).toEqual([
    'Bearer secret-1',
    'Bearer secret-2',
    'Bearer secret-3',
    'Bearer secret-2',
  ])
  const printed = JSON.stringify(logs.map((l) => l.mock.calls))
  expect(printed).toContain('key 1/3')
  expect(printed).not.toContain('secret-')
})

test('a refused key (401) is skipped on subsequent calls without leaking secrets', async () => {
  process.env.LLM_API_KEYS = 'secret-bad,secret-ok'
  queue.main!.push({ status: 401, body: { error: 'invalid secret-bad' } }, say(good), say(good))
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen.map((s) => s.key)).toEqual(['Bearer secret-bad', 'Bearer secret-ok', 'Bearer secret-ok'])
  const printed = JSON.stringify(logs.map((l) => l.mock.calls))
  expect(printed).not.toContain('secret-')
})

test('when all keys are cooling down, it goes straight to the backup', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2'
  queue.main!.push({ status: 429, body: {}, headers: { 'retry-after': '60' } }, { status: 429, body: {}, headers: { 'retry-after': '60' } })
  queue.backup!.push(say(good), say(good))
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen.map((s) => s.who)).toEqual(['main', 'main', 'backup', 'backup'])
})

test('a 429 on the fix-it retry rotates to the next key with full conversation history', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2'
  queue.main!.push(say(bad), { status: 429, body: {} }, say(good))
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen.map((s) => s.key)).toEqual(['Bearer secret-1', 'Bearer secret-2', 'Bearer secret-1'])
  expect(JSON.parse(seen[1]!.body).messages).toHaveLength(4)
  expect(JSON.parse(seen[2]!.body).messages).toHaveLength(4)
})

test('two format errors mean unclear and do not cool down keys or call backup', async () => {
  process.env.LLM_API_KEYS = 'secret-1,secret-2'
  queue.main!.push(
    { status: 400, body: { error: { code: 'json_validate_failed', message: 'bad' } } },
    say('not json'),
    say(good),
  )
  await expect(draftCrm('???')).rejects.toMatchObject({ reason: 'unclear' })
  // Next call still succeeds on main (neither key cooled down, backup untouched).
  expect((await draftCrm('gym')).name).toBe('Gym')
  expect(seen.map((s) => s.who)).toEqual(['main', 'main', 'main'])
  expect(seen.map((s) => s.key)).toEqual(['Bearer secret-1', 'Bearer secret-2', 'Bearer secret-1'])
})
