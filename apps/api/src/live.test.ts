// Needs Kafka and Redis, as `docker compose up -d --wait` starts them. Nothing here is a stand-in.
import { afterAll, beforeAll, expect, spyOn, test } from 'bun:test'
import { person, personWithCrm, teammate } from '../test/people.ts'
import { pool } from './db.ts'
import { dropTopic, relay, startWorker } from './events.ts'
import { startLive } from './live.ts'
import { asVisitor } from './workspace.ts'

const servers = [startLive(0), startLive(0)] as const
let stopWorker: () => Promise<void>
const quiet = spyOn(console, 'warn').mockImplementation(() => {})
beforeAll(async () => {
  stopWorker = await startWorker()
})
afterAll(async () => {
  await Promise.all(servers.map((server) => server.stop()))
  await stopWorker()
  await dropTopic()
  quiet.mockRestore()
})

type Told = { ready?: true; id?: string; object?: string; record?: any }
// What a browser does: connect with the sign-in cookie, and keep what arrives.
async function watch(who: { cookie: string }, crm: string, server = 0, origin = process.env.BETTER_AUTH_URL!) {
  const told: Told[] = []
  let closed: number | undefined
  let heard = () => {}
  const socket = new WebSocket(`ws://127.0.0.1:${servers[server]!.port}/live/${crm}`, { headers: { cookie: who.cookie, origin } } as any)
  socket.onmessage = (event) => (told.push(JSON.parse(String(event.data))), heard())
  socket.onclose = (event) => ((closed = event.code), heard())
  const until = async <T>(found: () => T | undefined | false): Promise<T> => {
    for (;;) {
      const value = found()
      if (value) return value
      await new Promise<void>((resolve) => (heard = resolve))
    }
  }
  await until(() => told.some((t) => t.ready) || closed)
  return { told, socket, closed: () => until(() => closed), about: (id: string, when: (t: Told) => boolean = () => true) => until(() => told.find((t) => t.id === id && when(t))) }
}

test('a card that someone moves is told to a teammate on another server, and to nobody else', async () => {
  const owner = await personWithCrm()
  const other = await personWithCrm()
  const viewer = await watch(await teammate(owner, 'viewer'), owner.crm, 1)
  const stranger = await watch(other, other.crm, 1)
  const [kabir] = (await owner.list()).filter((r) => r.data[owner.name] === 'Kabir')
  const joined = owner.students.stages[2]!.id

  await owner.call('PATCH', `crm/${owner.crm}/records/${kabir.id}`, { stageId: joined })
  // News of the lead being made may still come first, with the old stage.
  const moved = await viewer.about(kabir.id, (t) => t.record?.stageId === joined)
  expect(moved).toEqual({ id: kabir.id, object: owner.students.id, record: { ...kabir, stageId: joined } })

  await owner.call('DELETE', `crm/${owner.crm}/records/${kabir.id}`)
  expect(await viewer.about(kabir.id, (t) => t.record === null)).toEqual({ id: kabir.id, object: owner.students.id, record: null })
  // Making a CRM also leaves events, for its example leads. Those may arrive here, but only for the own CRM.
  const own = [...(await other.list()).map((r) => r.id)]
  expect(stranger.told.filter((t) => t.id && !own.includes(t.id))).toEqual([])
})

test('a lead from the website is told too', async () => {
  const owner = await personWithCrm()
  const board = await watch(owner, owner.crm)
  const id = crypto.randomUUID()
  await asVisitor(owner.crm, (db) =>
    db.query('insert into records (id, workspace_id, object_id, data) values ($1, $2, $3, $4)', [id, owner.crm, owner.students.id, { [owner.name]: 'Visitor' }]),
  )
  expect((await board.about(id)).record.data).toEqual({ [owner.name]: 'Visitor' })
})

test('a rule gives a new lead to a teammate, and everyone sees that live', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  const action = { type: 'assign', fieldId: owner.teacher, userId: asha.id }
  expect((await owner.call('POST', `crm/${owner.crm}/automations`, { objectId: owner.students.id, trigger: { type: 'created' }, action })).status).toBe(201)
  const board = await watch(asha, owner.crm, 1)
  const id = crypto.randomUUID()
  await asVisitor(owner.crm, (db) =>
    db.query('insert into records (id, workspace_id, object_id, data) values ($1, $2, $3, $4)', [id, owner.crm, owner.students.id, { [owner.name]: 'Visitor' }]),
  )
  await board.about(id, (t) => t.record.data[owner.teacher] === asha.id)
})

test('when an owner changes the CRM itself, open boards are told to look again', async () => {
  const owner = await personWithCrm()
  const board = await watch(await teammate(owner, 'viewer'), owner.crm, 1)
  const change = { type: 'addField', objectId: owner.students.id, id: crypto.randomUUID(), name: 'Notes', fieldType: 'text', options: [] }
  expect((await owner.call('POST', `crm/${owner.crm}/changes`, { base: 1, changes: [change] })).status).toBe(201)
  // Not about any list, so a board loads its page again.
  expect(await board.about(owner.crm)).toEqual({ id: owner.crm, object: owner.crm, record: null })
})

test('without a sign-in, a place on the team, or our own page, nobody gets in', async () => {
  const owner = await personWithCrm()
  const none = 1006 // the connection was refused, so it never opened
  expect(await (await watch({ cookie: '' }, owner.crm)).closed()).toBe(none)
  expect(await (await watch(await person(), owner.crm)).closed()).toBe(none)
  expect(await (await watch(owner, 'not-a-crm')).closed()).toBe(none)
  // A page of someone else, opened in the browser of someone who is signed in.
  expect(await (await watch(owner, owner.crm, 0, 'https://evil.example')).closed()).toBe(none)
})

test('someone who is removed or signs out hears nothing more', async () => {
  const owner = await personWithCrm()
  const [removed, gone] = [await teammate(owner, 'member'), await teammate(owner, 'member')]
  const boards = [await watch(removed, owner.crm), await watch(gone, owner.crm, 1)]
  await owner.call('DELETE', `crm/${owner.crm}/members/${removed.id}`)
  await pool.query('delete from session where "userId" = $1', [gone.id])

  await owner.call('POST', `crm/${owner.crm}/records`, { objectId: owner.students.id, stageId: owner.students.stages[0]!.id, data: { [owner.name]: 'Secret' } })
  expect(await Promise.all(boards.map((board) => board.closed()))).toEqual([4403, 4403])
  expect(JSON.stringify(boards.map((board) => board.told))).not.toContain('Secret')
})

test('someone who opens the board while a change is being told stays, and hears the next one', async () => {
  const owner = await personWithCrm()
  const joins = await teammate(owner, 'member')
  const board = await watch(owner, owner.crm)
  const [lead] = await owner.list()
  // Holding on to the leads keeps the server busy with the first change.
  const db = await pool.connect()
  await db.query('begin')
  await db.query('lock table records in access exclusive mode')
  await pool.query(`insert into events (workspace_id, object_id, record_id, kind) values ($1, $2, $3, 'update')`, [owner.crm, owner.students.id, lead.id])
  while (!(await pool.query(`select 1 from pg_locks where not granted and relation = 'records'::regclass`)).rowCount) await Bun.sleep(5)
  const late = await watch(joins, owner.crm)
  await db.query('commit')
  db.release()
  await board.about(lead.id)

  await owner.call('PATCH', `crm/${owner.crm}/records/${lead.id}`, { stageId: owner.students.stages[2]!.id })
  expect((await late.about(lead.id, (t) => t.record.stageId === owner.students.stages[2]!.id)).record.id).toBe(lead.id)
})

test('one person can not fill a server with connections', async () => {
  const owner = await personWithCrm()
  const boards = await Promise.all(Array.from({ length: 20 }, () => watch(owner, owner.crm)))
  expect(await (await watch(owner, owner.crm)).closed()).toBe(1006)
  boards[0]!.socket.close()
  await boards[0]!.closed()
  // The place is free again, and others were never in the way.
  const free = async (who: { cookie: string }) => (await watch(who, owner.crm)).told[0]
  expect(await free(await teammate(owner, 'viewer'))).toEqual({ ready: true })
  while (!(await free(owner))) await Bun.sleep(5)
})

test('events wait when Kafka can not be reached, and are sent once', async () => {
  // Its own events only, so the worker of this file is stopped for a moment.
  await stopWorker()
  const { crm } = await personWithCrm()
  const waiting = async () => Number((await pool.query('select count(*) from events where workspace_id = $1 and sent_at is null', [crm])).rows[0].count)
  const before = await waiting()
  expect(before).toBeGreaterThan(0)
  await expect(relay(() => Promise.reject(new Error('Kafka is down')))).rejects.toThrow('Kafka is down')
  expect(await waiting()).toBe(before)

  const sent: string[] = []
  const send = async (changes: { crm: string }[]) => void sent.push(...changes.map((c) => c.crm))
  // Two workers at once never send the same event.
  await Promise.all([relay(send), relay(send)])
  while (await relay(send));
  expect(await waiting()).toBe(0)
  expect(sent.filter((c) => c === crm)).toHaveLength(before)
  stopWorker = await startWorker()
})
