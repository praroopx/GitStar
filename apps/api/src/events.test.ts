import { expect, test } from 'bun:test'
import { personWithCrm } from '../test/people.ts'
import { pool } from './db.ts'
import { asVisitor, inWorkspace } from './workspace.ts'

const eventsOf = async (record: string) =>
  (await pool.query('select kind, user_id as who, object_id as object, sent_at as sent from events where record_id = $1 order by id', [record])).rows

test('every change of a lead leaves an event that says who did it', async () => {
  const { id, crm, call, students, name } = await personWithCrm()
  const { body: lead } = await call('POST', `crm/${crm}/records`, { objectId: students.id, stageId: students.stages[0]!.id, data: { [name]: 'Meena' } })
  await call('PATCH', `crm/${crm}/records/${lead.id}`, { stageId: students.stages[1]!.id })
  await call('DELETE', `crm/${crm}/records/${lead.id}`)
  const event = { who: id, object: students.id, sent: null }
  expect(await eventsOf(lead.id)).toEqual([{ kind: 'insert', ...event }, { kind: 'update', ...event }, { kind: 'delete', ...event }])
})

test('a visitor leaves an event without a name, though a visitor can read nothing', async () => {
  const { crm, students, name } = await personWithCrm()
  const lead = crypto.randomUUID()
  await asVisitor(crm, (db) => db.query('insert into records (id, workspace_id, object_id, data) values ($1, $2, $3, $4)', [lead, crm, students.id, { [name]: 'V' }]))
  expect(await eventsOf(lead)).toMatchObject([{ kind: 'insert', who: null }])
})

test('a change that is undone leaves no event', async () => {
  const { id, crm, students, name } = await personWithCrm()
  const lead = crypto.randomUUID()
  const undone = inWorkspace(id, crm, 'member', async (db) => {
    await db.query('insert into records (id, workspace_id, object_id, data) values ($1, $2, $3, $4)', [lead, crm, students.id, { [name]: 'X' }])
    throw new Error('stop')
  })
  await expect(undone).rejects.toThrow('stop')
  expect(await eventsOf(lead)).toEqual([])
})

test('work inside a CRM can neither read nor make up events, and a CRM can still be deleted', async () => {
  const { id, crm } = await personWithCrm()
  for (const sql of ['select * from events', `insert into events (workspace_id, object_id, record_id, kind) values ('${crm}', '${crm}', '${crm}', 'insert')`]) {
    await expect(inWorkspace(id, crm, 'owner', (db) => db.query(sql))).rejects.toThrow('permission denied')
  }
  await pool.query('delete from workspaces where id = $1', [crm])
  expect((await pool.query('select 1 from events where workspace_id = $1', [crm])).rowCount).toBe(0)
})
