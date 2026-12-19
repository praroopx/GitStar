import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test'
import { app } from './app.ts'
import type { Blueprint } from './blueprint.ts'
import { pool } from './db.ts'

const draft = {
  name: 'Coaching CRM',
  objects: [
    {
      name: 'Student',
      plural: 'Students',
      fields: [
        { name: 'Student name', type: 'text', options: [] },
        { name: 'Monthly fee', type: 'money', options: [] },
        { name: 'Phone', type: 'phone', options: [] },
      ],
      stages: ['Enquiry', 'Demo', 'Joined'],
      samples: [
        { stage: 'Enquiry', values: [{ field: 'Student name', value: 'Riya' }] },
        { stage: 'Demo', values: [{ field: 'Student name', value: 'Kabir' }, { field: 'Monthly fee', value: '2500' }] },
      ],
    },
    { name: 'Class', plural: 'Classes', fields: [{ name: 'Class name', type: 'text', options: [] }], stages: [], samples: [] },
  ],
}

let asked = 0
let aiStatus = 200
const ai = Bun.serve({
  port: 0,
  fetch() {
    asked++
    return Response.json({ choices: [{ message: { content: JSON.stringify(draft) } }] }, { status: aiStatus })
  },
})
beforeAll(() => {
  Object.assign(process.env, { LLM_BASE_URL: `http://127.0.0.1:${ai.port}/`, LLM_API_KEY: 'test', LLM_MODEL: 'test' })
  delete process.env.LLM_BACKUP_API_KEY
})
beforeEach(() => void (aiStatus = 200))
afterAll(() => ai.stop(true))

let people = 0
async function person() {
  const n = ++people
  const account = { name: `Person ${n}`, email: `crm-${n}@example.com`, password: 'correct horse battery' }
  const headers = { 'content-type': 'application/json', origin: process.env.BETTER_AUTH_URL!, 'x-forwarded-for': `192.0.2.${n}` }
  await app.request('/api/auth/sign-up/email', { method: 'POST', headers, body: JSON.stringify(account) })
  const signIn = await app.request('/api/auth/sign-in/email', { method: 'POST', headers, body: JSON.stringify(account) })
  const cookie = signIn.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  return async (method: string, path = '', body?: unknown) => {
    const response = await app.request(`/api/crm${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : undefined }
  }
}

async function personWithCrm() {
  const call = await person()
  expect((await call('POST', '', { draft })).status).toBe(201)
  const { objects } = (await call('GET')).body.blueprint as Blueprint
  const [students, classes] = objects as [Blueprint['objects'][0], Blueprint['objects'][0]]
  const [name, fee, phone] = students.fields.map((f) => f.id) as [string, string, string]
  const list = async () => (await call('GET', `/records?object=${students.id}`)).body as any[]
  return { call, students, classes, name, fee, phone, list }
}

test('describe, save, list', async () => {
  const call = await person()
  expect(await call('GET')).toEqual({ status: 200, body: null })
  const designed = await call('POST', '/draft', { description: 'I run a coaching class' })
  expect(designed).toEqual({ status: 200, body: draft })
  expect((await call('GET')).body).toBeNull()

  expect((await call('POST', '', { draft: designed.body })).status).toBe(201)
  const { name, blueprint } = (await call('GET')).body
  expect(name).toBe('Coaching CRM')
  const [students, classes] = blueprint.objects
  const records = (await call('GET', `/records?object=${students.id}`)).body
  const inStages = records.map((r: any) => [r.data[students.fields[0].id], students.stages.find((s: any) => s.id === r.stageId).name])
  expect(inStages.sort()).toEqual([['Kabir', 'Demo'], ['Riya', 'Enquiry']])
  expect((await call('GET', `/records?object=${classes.id}`)).body).toEqual([])
})

test('saving twice at the same moment makes one CRM', async () => {
  const call = await person()
  const both = await Promise.all([call('POST', '', { draft }), call('POST', '', { draft })])
  expect(both.map((r) => r.status).sort()).toEqual([201, 409])
  const { blueprint } = (await call('GET')).body
  expect((await call('GET', `/records?object=${blueprint.objects[0].id}`)).body).toHaveLength(2)
})

test('a broken draft is refused and nothing is saved', async () => {
  const call = await person()
  expect((await call('POST', '', { draft: { ...draft, objects: [] } })).status).toBe(400)
  expect((await call('POST', '', {})).status).toBe(400)
  expect((await call('GET')).body).toBeNull()
})

test('add, change and delete a record', async () => {
  const { call, students, name, fee, phone, list } = await personWithCrm()
  const [enquiry, , joined] = students.stages.map((s) => s.id)
  const added = await call('POST', '/records', { objectId: students.id, stageId: enquiry, data: { [name]: 'Sara', [fee]: 2500 } })
  expect(added.status).toBe(201)
  expect(added.body).toMatchObject({ stageId: enquiry, data: { [name]: 'Sara', [fee]: 2500 } })
  expect((await list())[0].id).toBe(added.body.id)

  const path = `/records/${added.body.id}`
  expect((await call('PATCH', path, { stageId: joined })).body).toMatchObject({ stageId: joined, data: { [name]: 'Sara', [fee]: 2500 } })
  expect((await call('PATCH', path, { data: { [fee]: null, [phone]: '98765' } })).body.data).toEqual({ [name]: 'Sara', [phone]: '98765' })

  expect((await call('DELETE', path)).status).toBe(204)
  expect((await call('DELETE', path)).status).toBe(404)
  expect(await list()).toHaveLength(2)
})

test('two changes to different fields at the same moment both survive', async () => {
  const { call, name, fee, phone, list } = await personWithCrm()
  const { id } = (await list())[0]
  await Promise.all([call('PATCH', `/records/${id}`, { data: { [fee]: 900 } }), call('PATCH', `/records/${id}`, { data: { [phone]: '12345' } })])
  const { data } = (await list()).find((r) => r.id === id)
  expect(data).toMatchObject({ [fee]: 900, [phone]: '12345' })
  expect(data[name]).toBeString()
})

test('values that do not fit the blueprint are refused and nothing is saved', async () => {
  const { call, students, classes, name, fee, list } = await personWithCrm()
  const stageId = students.stages[0]!.id
  const before = await list()
  const wrong = await call('POST', '/records', { objectId: students.id, stageId, data: { [name]: '', [fee]: 'lots' } })
  expect(wrong.status).toBe(400)
  expect(wrong.body.fields).toEqual({ [name]: 'Student name is required', [fee]: 'Enter a number' })

  const id = before[0].id
  for (const [method, path, body] of [
    ['POST', '/records', { objectId: crypto.randomUUID(), stageId, data: { [name]: 'x' } }],
    ['POST', '/records', { objectId: students.id, stageId: crypto.randomUUID(), data: { [name]: 'x' } }],
    ['POST', '/records', { objectId: students.id, stageId: null, data: { [name]: 'x' } }],
    ['POST', '/records', { objectId: students.id, stageId, data: { [name]: 'x', nope: 1 } }],
    ['POST', '/records', { objectId: classes.id, stageId, data: { [classes.fields[0]!.id]: 'x' } }],
    ['PATCH', `/records/${id}`, { stageId: crypto.randomUUID() }],
    ['PATCH', `/records/${id}`, { stageId: null }],
    ['PATCH', `/records/${id}`, { data: { [name]: null } }],
    ['PATCH', `/records/${id}`, 'nonsense'],
  ] as const) {
    expect([path, (await call(method, path, body)).status]).toEqual([path, 400])
  }
  expect(await list()).toEqual(before)
})

test('one person can never see or touch what another person has', async () => {
  const a = await personWithCrm()
  const b = await personWithCrm()
  const before = await a.list()
  const path = `/records/${before[0].id}`

  expect((await b.call('GET', `/records?object=${a.students.id}`)).status).toBe(404)
  expect((await b.call('PATCH', path, { stageId: a.students.stages[2]!.id })).status).toBe(404)
  expect((await b.call('PATCH', path, { data: { [a.name]: 'Stolen' } })).status).toBe(404)
  expect((await b.call('DELETE', path)).status).toBe(404)
  expect((await b.call('POST', '/records', { objectId: a.students.id, stageId: a.students.stages[0]!.id, data: { [a.name]: 'x' } })).status).toBe(400)
  expect(await a.list()).toEqual(before)
  expect((await b.list()).map((r) => r.id)).not.toContain(before[0].id)
})

test('ten designs a day, and a busy AI does not use one up', async () => {
  const call = await person()
  const design = () => call('POST', '/draft', { description: 'gym' })
  aiStatus = 503
  expect((await design()).status).toBe(503)
  aiStatus = 200
  const ten = await Promise.all(Array.from({ length: 10 }, design))
  expect(ten.map((r) => r.status)).toEqual(Array(10).fill(200))
  const before = asked
  expect((await design()).status).toBe(429)
  expect(asked).toBe(before)

  await pool.query(`update ai_requests set created_at = now() - interval '25 hours'`)
  expect((await design()).status).toBe(200)
})

test('descriptions must have 1 to 2,000 characters', async () => {
  const call = await person()
  for (const description of ['  ', 'x'.repeat(2001), 5, undefined]) expect((await call('POST', '/draft', { description })).status).toBe(400)
})

test('signed out people get nothing', async () => {
  for (const [method, path] of [['GET', ''], ['POST', ''], ['POST', '/draft'], ['GET', '/records'], ['POST', '/records'], ['PATCH', '/records/x'], ['DELETE', '/records/x']] as const) {
    expect((await app.request(`/api/crm${path}`, { method })).status).toBe(401)
  }
})

test('ids that make no sense are not found, not a crash', async () => {
  const { call } = await personWithCrm()
  expect((await call('GET', '/records?object=nope')).status).toBe(404)
  expect((await call('PATCH', '/records/nope', { data: {} })).status).toBe(404)
  expect((await call('DELETE', '/records/nope')).status).toBe(404)
})
