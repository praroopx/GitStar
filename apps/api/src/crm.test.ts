import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test'
import { draft, person, personWithCrm, teammate } from '../test/people.ts'
import { resetKeyPool } from './ai.ts'
import { app } from './app.ts'
import { pool } from './db.ts'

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
  delete process.env.LLM_API_KEYS
  delete process.env.LLM_BACKUP_API_KEY
  delete process.env.LLM_BACKUP_API_KEYS
})
beforeEach(() => {
  resetKeyPool()
  aiStatus = 200
})
afterAll(() => ai.stop(true))

test('describe, save, list', async () => {
  const { call } = await person()
  expect(await call('GET', 'crm')).toEqual({ status: 200, body: [] })
  const designed = await call('POST', 'crm/draft', { description: 'I run a coaching class' })
  expect(designed).toEqual({ status: 200, body: { id: expect.any(String), draft } })
  expect((await call('GET', 'crm')).body).toEqual([])

  const { id } = designed.body
  expect(await call('POST', 'crm', designed.body)).toEqual({ status: 201, body: { id } })
  expect((await call('GET', 'crm')).body).toEqual([{ id, name: 'Coaching CRM', logo: null, role: 'owner' }])
  const { name, role, blueprint, counts } = (await call('GET', `crm/${id}`)).body
  expect(counts).toEqual({ [blueprint.objects[0].id]: 2 })
  expect([name, role]).toEqual(['Coaching CRM', 'owner'])
  const [students, classes] = blueprint.objects
  const records = (await call('GET', `crm/${id}/records?object=${students.id}`)).body
  const inStages = records.map((r: any) => [r.data[students.fields[0].id], students.stages.find((s: any) => s.id === r.stageId).name])
  expect(inStages.sort()).toEqual([['Kabir', 'Demo'], ['Riya', 'Enquiry']])
  expect((await call('GET', `crm/${id}/records?object=${classes.id}`)).body).toEqual([])
})

test('saving one design twice at the same moment makes one CRM, and two designs make two', async () => {
  const { call } = await person()
  const id = crypto.randomUUID()
  const both = await Promise.all([call('POST', 'crm', { id, draft }), call('POST', 'crm', { id, draft })])
  expect(both.map((r) => r.status).sort()).toEqual([200, 201])
  expect(both.map((r) => r.body.id)).toEqual([id, id])
  const { blueprint } = (await call('GET', `crm/${id}`)).body
  expect((await call('GET', `crm/${id}/records?object=${blueprint.objects[0].id}`)).body).toHaveLength(2)

  expect((await call('POST', 'crm', { id: crypto.randomUUID(), draft })).status).toBe(201)
  expect((await call('GET', 'crm')).body).toHaveLength(2)

  const stranger = await person()
  expect((await stranger.call('POST', 'crm', { id, draft })).status).toBe(409)
  expect((await stranger.call('GET', 'crm')).body).toEqual([])
})

test('a broken draft is refused and nothing is saved', async () => {
  const { call } = await person()
  const id = crypto.randomUUID()
  expect((await call('POST', 'crm', { id, draft: { ...draft, objects: [] } })).status).toBe(400)
  expect((await call('POST', 'crm', { id: 'nope', draft })).status).toBe(400)
  expect((await call('POST', 'crm', {})).status).toBe(400)
  expect((await call('GET', 'crm')).body).toEqual([])
})

test('add, change and delete a record', async () => {
  const { call, crm, students, name, fee, phone, list } = await personWithCrm()
  const [enquiry, , joined] = students.stages.map((s) => s.id)
  const added = await call('POST', `crm/${crm}/records`, { objectId: students.id, stageId: enquiry, data: { [name]: 'Sara', [fee]: 2500 } })
  expect(added.status).toBe(201)
  expect(added.body).toMatchObject({ stageId: enquiry, data: { [name]: 'Sara', [fee]: 2500 } })
  expect((await list())[0].id).toBe(added.body.id)

  const path = `crm/${crm}/records/${added.body.id}`
  expect((await call('PATCH', path, { stageId: joined })).body).toMatchObject({ stageId: joined, data: { [name]: 'Sara', [fee]: 2500 } })
  expect((await call('PATCH', path, { data: { [fee]: null, [phone]: '98765' } })).body.data).toEqual({ [name]: 'Sara', [phone]: '98765' })

  expect((await call('DELETE', path)).status).toBe(204)
  expect((await call('DELETE', path)).status).toBe(404)
  expect(await list()).toHaveLength(2)
})

test('two changes to different fields at the same moment both survive', async () => {
  const { call, crm, name, fee, phone, list } = await personWithCrm()
  const { id } = (await list())[0]
  await Promise.all([call('PATCH', `crm/${crm}/records/${id}`, { data: { [fee]: 900 } }), call('PATCH', `crm/${crm}/records/${id}`, { data: { [phone]: '12345' } })])
  const { data } = (await list()).find((r) => r.id === id)
  expect(data).toMatchObject({ [fee]: 900, [phone]: '12345' })
  expect(data[name]).toBeString()
})

test('values that do not fit the blueprint are refused and nothing is saved', async () => {
  const { call, crm, students, classes, name, fee, list } = await personWithCrm()
  const stageId = students.stages[0]!.id
  const before = await list()
  const wrong = await call('POST', `crm/${crm}/records`, { objectId: students.id, stageId, data: { [name]: '', [fee]: 'lots' } })
  expect(wrong.status).toBe(400)
  expect(wrong.body.fields).toEqual({ [name]: 'Student name is required', [fee]: 'Enter a number' })

  const id = before[0].id
  for (const [method, path, body] of [
    ['POST', `crm/${crm}/records`, { objectId: crypto.randomUUID(), stageId, data: { [name]: 'x' } }],
    ['POST', `crm/${crm}/records`, { objectId: students.id, stageId: crypto.randomUUID(), data: { [name]: 'x' } }],
    ['POST', `crm/${crm}/records`, { objectId: students.id, stageId: null, data: { [name]: 'x' } }],
    ['POST', `crm/${crm}/records`, { objectId: students.id, stageId, data: { [name]: 'x', nope: 1 } }],
    ['POST', `crm/${crm}/records`, { objectId: classes.id, stageId, data: { [classes.fields[0]!.id]: 'x' } }],
    ['PATCH', `crm/${crm}/records/${id}`, { stageId: crypto.randomUUID() }],
    ['PATCH', `crm/${crm}/records/${id}`, { stageId: null }],
    ['PATCH', `crm/${crm}/records/${id}`, { data: { [name]: null } }],
    ['PATCH', `crm/${crm}/records/${id}`, 'nonsense'],
  ] as const) {
    expect([path, (await call(method, path, body)).status]).toEqual([path, 400])
  }
  expect(await list()).toEqual(before)
})

test('a person field holds a teammate, and nobody else', async () => {
  const owner = await personWithCrm()
  const { call, crm, teacher, name, fee, list } = owner
  const asha = await teammate(owner, 'member')
  const stranger = await person()
  const [record] = await list()
  const path = `crm/${crm}/records/${record.id}`
  expect((await list()).every((r) => !(teacher in r.data))).toBe(true)

  expect((await call('PATCH', path, { data: { [teacher]: stranger.id } })).body.fields).toEqual({ [teacher]: 'Choose someone on the team' })
  expect((await call('PATCH', path, { data: { [teacher]: asha.id } })).body.data[teacher]).toBe(asha.id)
  expect((await call('GET', `crm/${crm}`)).body.people).toContainEqual({ id: asha.id, name: asha.name })

  // Leaving keeps the record as it was, and other fields can still change.
  expect((await asha.call('DELETE', `crm/${crm}/members/${asha.id}`)).status).toBe(204)
  expect((await call('PATCH', path, { data: { [fee]: 10 } })).body.data).toMatchObject({ [teacher]: asha.id, [fee]: 10 })
  expect((await call('PATCH', path, { data: { [name]: 'New', [teacher]: asha.id } })).status).toBe(400)
})

test('one CRM can never see or touch another', async () => {
  const a = await personWithCrm()
  const b = await personWithCrm()
  const before = await a.list()
  const id = before[0].id
  const stage = a.students.stages[2]!.id

  // Through A's own address, and by slipping A's ids into B's address.
  for (const crm of [a.crm, b.crm]) {
    const at = `crm/${crm}/records`
    expect((await b.call('GET', `${at}?object=${a.students.id}`)).status).toBe(404)
    expect((await b.call('PATCH', `${at}/${id}`, { stageId: stage })).status).toBe(404)
    expect((await b.call('PATCH', `${at}/${id}`, { data: { [a.name]: 'Stolen' } })).status).toBe(404)
    expect((await b.call('DELETE', `${at}/${id}`)).status).toBe(404)
    expect((await b.call('POST', at, { objectId: a.students.id, stageId: stage, data: { [a.name]: 'x' } })).status).toBeOneOf([400, 404])
  }
  expect((await b.call('GET', `crm/${a.crm}`)).status).toBe(404)
  expect((await b.call('GET', `crm/${crypto.randomUUID()}`)).body).toEqual((await b.call('GET', `crm/${a.crm}`)).body)
  expect(await a.list()).toEqual(before)
  expect((await b.list()).map((r) => r.id)).not.toContain(id)
})

test('ten designs a day, and a busy AI does not use one up', async () => {
  const { call } = await person()
  const design = () => call('POST', 'crm/draft', { description: 'gym' })
  aiStatus = 503
  expect((await design()).status).toBe(503)
  aiStatus = 200
  resetKeyPool()
  const ten = await Promise.all(Array.from({ length: 10 }, design))
  expect(ten.map((r) => r.status)).toEqual(Array(10).fill(200))
  const before = asked
  expect((await design()).status).toBe(429)
  expect(asked).toBe(before)

  await pool.query(`update ai_requests set created_at = now() - interval '25 hours'`)
  expect((await design()).status).toBe(200)
})

test('everyone together may ask 400 times a day, also at the same moment, and nobody is blamed', async () => {
  await pool.query('delete from ai_requests')
  const people = await Promise.all([person(), person(), person()])
  await pool.query(`insert into ai_requests (guest, created_at) select true, now() - interval '25 hours' from generate_series(1, 9)`)
  await pool.query(`insert into ai_requests (guest, kind) select g <= 30, case when g % 2 = 0 then 'design' else 'change' end from generate_series(1, 398) g`)
  const design = ({ call }: (typeof people)[0]) => call('POST', 'crm/draft', { description: 'gym' })
  const answers = await Promise.all([...people, ...people].map(design))
  expect(answers.map((r) => r.status).sort()).toEqual([200, 200, 429, 429, 429, 429])
  const { message } = answers.find((r) => r.status === 429)!.body
  expect(message).toContain('everyone')
  expect(message).not.toMatch(/you have used/i)

  // A build and a typed change count too.
  const owner = await personWithCrm()
  const before = asked
  expect(await owner.call('POST', 'builds', { description: 'I run a small gym in Pune' })).toEqual({ status: 429, body: { message } })
  expect(await owner.call('POST', `crm/${owner.crm}/changes/draft`, { text: 'add a field' })).toEqual({ status: 429, body: { message } })
  expect(asked).toBe(before)
  await pool.query('delete from ai_requests')
})

test('descriptions must have 1 to 2,000 characters', async () => {
  const { call } = await person()
  for (const description of ['  ', 'x'.repeat(2001), 5, undefined]) expect((await call('POST', 'crm/draft', { description })).status).toBe(400)
})

test('signed out people get nothing', async () => {
  const id = crypto.randomUUID()
  for (const [method, path] of [
    ['GET', 'crm'], ['POST', 'crm'], ['POST', 'crm/draft'], ['GET', `crm/${id}`],
    ['GET', `crm/${id}/records`], ['POST', `crm/${id}/records`], ['PATCH', `crm/${id}/records/x`], ['DELETE', `crm/${id}/records/x`],
    ['GET', `crm/${id}/team`], ['POST', `crm/${id}/invites`], ['DELETE', `crm/${id}/invites/x`], ['PATCH', `crm/${id}/members/x`], ['DELETE', `crm/${id}/members/x`],
    ['POST', 'join/x'],
  ] as const) {
    expect([path, (await app.request(`/api/${path}`, { method })).status]).toEqual([path, 401])
  }
})

test('ids that make no sense are not found, not a crash', async () => {
  const { call, crm } = await personWithCrm()
  for (const [method, path] of [
    ['GET', 'crm/nope'], ['GET', 'crm/nope/team'], ['GET', `crm/${crm}/records?object=nope`], ['PATCH', `crm/${crm}/records/nope`],
    ['DELETE', `crm/${crm}/records/nope`], ['DELETE', `crm/${crm}/invites/nope`], ['DELETE', `crm/${crm}/members/nope`], ['GET', 'join/nope'],
  ] as const) {
    expect([path, (await call(method, path, method === 'PATCH' ? { data: {} } : undefined)).status]).toEqual([path, 404])
  }
})
