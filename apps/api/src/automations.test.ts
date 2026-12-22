import { afterAll, beforeEach, expect, spyOn, test } from 'bun:test'
import { personWithCrm, teammate } from '../test/people.ts'
import { match, perform, sweep } from './automate.ts'
import { pool } from './db.ts'
import { asVisitor } from './workspace.ts'

type Owner = Awaited<ReturnType<typeof personWithCrm>>
const created = { type: 'created' }
const errors = spyOn(console, 'error').mockImplementation(() => {})
afterAll(() => errors.mockRestore())

// The outside world: email and web addresses.
let emails: { to: string; subject: string; text: string }[] = []
let calls: { url: string; body: any }[] = []
let down = false
const world = {
  email: async (mail: (typeof emails)[0]) => void (down ? fail('no answer') : emails.push(mail)),
  call: async (url: string, body: unknown) => void (down ? fail('no answer') : calls.push({ url, body })),
}
const fail = (message: string): never => {
  throw new Error(message)
}
beforeEach(async () => {
  emails = []
  calls = []
  down = false
  await pool.query('delete from automations')
  await pool.query('delete from events')
})

// What the worker does: look at each event, then do what is waiting.
async function work() {
  const { rows } = await pool.query<{ id: string }>('select id from events order by id')
  for (const { id } of rows) await match(id)
  while (await perform(world));
}
const add = async (owner: Owner, trigger: object, action: object, object = owner.students.id) => {
  const made = await owner.call('POST', `crm/${owner.crm}/automations`, { objectId: object, trigger, action })
  expect(made).toMatchObject({ status: 201 })
  return made.body.id as string
}
const see = async (owner: Owner) => (await owner.call('GET', `crm/${owner.crm}/automations`)).body
const newLead = async (owner: Owner, data: object = {}, stage = 0) =>
  (await owner.call('POST', `crm/${owner.crm}/records`, { objectId: owner.students.id, stageId: owner.students.stages[stage]!.id, data: { [owner.name]: 'Meena', [owner.phone]: '98222 41714', ...data } })).body
const move = (owner: Owner, lead: string, stage: number) => owner.call('PATCH', `crm/${owner.crm}/records/${lead}`, { stageId: owner.students.stages[stage]!.id })
const lead = async (owner: Owner, id: string) => (await owner.list()).find((r) => r.id === id)
const daysAgo = (id: string, days: number) => pool.query(`update records set updated_at = now() - $2 * interval '1 day' where id = $1`, [id, days])
const onSince = (id: string, days: number) => pool.query(`update automations set since = now() - $2 * interval '1 day' where id = $1`, [id, days])

test('owners make, switch off and delete rules, and the team can look', async () => {
  const owner = await personWithCrm()
  const member = await teammate(owner, 'member')
  const action = { type: 'assign', fieldId: owner.teacher, userId: member.id }
  const id = await add(owner, created, action)
  const rule = { id, objectId: owner.students.id, trigger: created, action, enabled: true }
  expect(await see(owner)).toMatchObject({ rules: [rule], runs: [] })
  expect((await member.call('GET', `crm/${owner.crm}/automations`)).body.rules).toHaveLength(1)

  const path = `crm/${owner.crm}/automations/${id}`
  for (const [method, where, body] of [['POST', `crm/${owner.crm}/automations`, rule], ['PATCH', path, { enabled: false }], ['DELETE', path]] as const) {
    expect((await member.call(method, where, body)).status).toBe(403)
  }
  expect((await owner.call('PATCH', path, { enabled: false })).status).toBe(204)
  expect((await see(owner)).rules[0].enabled).toBe(false)
  await newLead(owner)
  await work()
  expect((await see(owner)).runs).toEqual([])
  expect((await owner.call('DELETE', path)).status).toBe(204)
  expect((await see(owner)).rules).toEqual([])
})

test('a rule that does not fit the CRM or the team is refused', async () => {
  const owner = await personWithCrm()
  const other = await personWithCrm()
  const email = { type: 'email', userId: owner.id }
  const tries = [
    [created, { type: 'assign', fieldId: owner.teacher, userId: other.id }], // not on the team
    [created, { type: 'assign', fieldId: owner.phone, userId: owner.id }], // not a person field
    [created, { type: 'emailAssigned', fieldId: other.teacher }],
    [{ type: 'moved', stageId: other.students.stages[0]!.id }, email],
    [{ type: 'quiet', days: 0, stageId: null }, email],
    [{ type: 'quiet', days: 1.5, stageId: null }, email],
    [created, { type: 'call', url: 'http://example.com/hook' }],
    [created, { type: 'call', url: 'https://user:pass@example.com/' }],
    [created, { type: 'call', url: 'file:///etc/passwd' }],
    [created, { type: 'shout' }],
  ]
  for (const [trigger, action] of tries) {
    const { status, body } = await owner.call('POST', `crm/${owner.crm}/automations`, { objectId: owner.students.id, trigger, action })
    expect([status, typeof body.message]).toEqual([400, 'string'])
  }
  expect((await owner.call('POST', `crm/${owner.crm}/automations`, { objectId: other.students.id, trigger: created, action: email })).status).toBe(400)
  expect((await other.call('GET', `crm/${owner.crm}/automations`)).status).toBe(404)
})

test('a lead from the website is given to a teammate once, though Kafka repeats itself', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  await add(owner, created, { type: 'assign', fieldId: owner.teacher, userId: asha.id })
  const id = crypto.randomUUID()
  await asVisitor(owner.crm, (db) => db.query('insert into records (id, workspace_id, object_id, data) values ($1, $2, $3, $4)', [id, owner.crm, owner.students.id, { [owner.name]: 'Visitor' }]))
  await work()
  await work()
  expect((await lead(owner, id)).data[owner.teacher]).toBe(asha.id)
  expect((await see(owner)).runs).toMatchObject([{ status: 'done', message: `Given to ${asha.name}`, name: 'Visitor' }])
})

test('a new lead that already has someone stays with them', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  await add(owner, created, { type: 'assign', fieldId: owner.teacher, userId: asha.id })
  const { id } = await newLead(owner, { [owner.teacher]: owner.id })
  await work()
  expect((await lead(owner, id)).data[owner.teacher]).toBe(owner.id)
  expect((await see(owner)).runs[0]).toMatchObject({ status: 'skipped' })
})

test('moving to the chosen stage sends one email with what is needed to call', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'viewer')
  const { id } = await newLead(owner)
  await add(owner, { type: 'moved', stageId: owner.students.stages[1]!.id }, { type: 'email', userId: asha.id })
  await move(owner, id, 2)
  await work()
  expect(emails).toEqual([])
  await move(owner, id, 1)
  // Saving something else in that stage is not a move.
  await owner.call('PATCH', `crm/${owner.crm}/records/${id}`, { data: { [owner.fee]: 5 } })
  await work()
  expect(emails).toHaveLength(1)
  expect(emails[0]).toMatchObject({ to: asha.email, subject: 'Meena is now at Demo' })
  for (const part of ['Meena', '98222 41714', `/w/${owner.crm}?object=${owner.students.id}`, 'Coaching CRM']) expect(emails[0]!.text).toContain(part)
})

test('a lead that nobody changes is reported once, and again only after a new change', async () => {
  const owner = await personWithCrm()
  const [old, fresh, elsewhere] = [await newLead(owner), await newLead(owner), await newLead(owner, {}, 2)]
  const rule = await add(owner, { type: 'quiet', days: 3, stageId: owner.students.stages[0]!.id }, { type: 'email', userId: owner.id })
  await daysAgo(old.id, 10)
  await daysAgo(elsewhere.id, 10)
  await daysAgo(fresh.id, 2)
  const quiet = async () => {
    await sweep()
    while (await perform(world));
  }
  // Just switched on, so nothing about the past.
  await quiet()
  expect(emails).toHaveLength(0)
  await onSince(rule, 4)
  await quiet()
  await quiet()
  expect(emails.map((e) => e.subject)).toEqual(['Meena has been waiting for 3 days'])
  await daysAgo(old.id, 5)
  await quiet()
  // The rule was switched on 4 days ago, so a change before that is still the same silence.
  expect(emails).toHaveLength(1)
  await daysAgo(old.id, 3.5)
  await quiet()
  expect(emails).toHaveLength(2)
})

test('a reminder that comes due while its list is removed is sent once the list is back', async () => {
  const owner = await personWithCrm()
  const { crm, call, students } = owner
  const [due, later] = [await newLead(owner), await newLead(owner)]
  await onSince(await add(owner, { type: 'quiet', days: 3, stageId: null }, { type: 'email', userId: owner.id }), 9)
  // Another rule still fits, and goes on as before.
  await pool.query('delete from records where workspace_id = $1 and id <> all($2)', [crm, [due.id, later.id]])
  const lesson = await call('POST', `crm/${crm}/records`, { objectId: owner.classes.id, stageId: null, data: { [owner.classes.fields[0]!.id]: 'Maths' } })
  await onSince(await add(owner, { type: 'quiet', days: 3, stageId: null }, { type: 'email', userId: owner.id }, owner.classes.id), 9)
  // This one was noted just before the list was removed.
  await daysAgo(due.id, 5)
  await sweep()
  expect((await call('POST', `crm/${crm}/changes`, { base: 1, changes: [{ type: 'removeObject', objectId: students.id }] })).status).toBe(201)
  await daysAgo(later.id, 4)
  await daysAgo(lesson.body.id, 4)
  const quiet = async () => {
    await sweep()
    let runs = 0
    for (let n; (n = await perform(world)); ) runs += n
    return runs
  }
  await quiet()
  expect(emails.map((e) => e.subject)).toEqual(['Maths has been waiting for 3 days'])
  expect((await see(owner)).runs).toHaveLength(1)
  // No new try every minute.
  expect(await quiet()).toBe(0)

  expect((await call('POST', `crm/${crm}/versions/1/restore`, { base: 2 })).status).toBe(201)
  expect(await quiet()).toBe(2)
  expect(emails.map((e) => e.subject)).toEqual(['Maths has been waiting for 3 days', '2 leads in Students have been waiting for 3 days'])
  expect(await quiet()).toBe(0)
})

test('what a rule does is not a change by a person', async () => {
  const owner = await personWithCrm()
  const { id } = await newLead(owner)
  await onSince(await add(owner, { type: 'quiet', days: 3, stageId: null }, { type: 'assign', fieldId: owner.teacher, userId: owner.id }), 9)
  await pool.query('delete from records where id <> $1 and workspace_id = $2', [id, owner.crm])
  await daysAgo(id, 5)
  for (let i = 0; i < 3; i++) {
    await sweep()
    while (await perform(world));
  }
  expect((await lead(owner, id)).data[owner.teacher]).toBe(owner.id)
  expect((await see(owner)).runs).toHaveLength(1)
})

test('many leads at once make one email, to whoever has them', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  await add(owner, created, { type: 'emailAssigned', fieldId: owner.teacher })
  for (const [name, who] of [['A', asha.id], ['B', asha.id], ['C', owner.id], ['D', undefined]] as const) await newLead(owner, { [owner.name]: name, ...(who && { [owner.teacher]: who }) })
  await work()
  expect(emails.map((e) => [e.to, e.subject]).sort()).toEqual([[asha.email, '2 new leads in Students'], [owner.email, 'New lead: C']].sort())
  expect((await see(owner)).runs.map((r: any) => [r.name, r.status]).sort()).toEqual([['A', 'done'], ['B', 'done'], ['C', 'done'], ['D', 'skipped']])
})

test('someone who left the team gets nothing, and the page says so', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  await add(owner, created, { type: 'email', userId: asha.id })
  await owner.call('DELETE', `crm/${owner.crm}/members/${asha.id}`)
  await newLead(owner)
  await work()
  expect(emails).toEqual([])
  const { rules, runs } = await see(owner)
  expect(runs[0]).toMatchObject({ status: 'failed' })
  expect(rules[0].problem).toContain('team')
})

test('when email is down it tries again later, and in the end says that it failed', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'email', userId: owner.id })
  await newLead(owner)
  down = true
  await work()
  const run = async () => (await see(owner)).runs[0]
  expect(await run()).toMatchObject({ status: 'waiting' })
  // Nothing more until the wait is over.
  expect(await perform(world)).toBe(0)
  const waited = () => pool.query('update automation_runs set next_try = now()')
  for (let i = 0; i < 3; i++) {
    await waited()
    await perform(world)
  }
  expect((await run()).status).toBe('waiting')
  await waited()
  await perform(world)
  expect(await run()).toMatchObject({ status: 'failed' })

  down = false
  await newLead(owner)
  await work()
  expect(emails).toHaveLength(1)
})

const many = (owner: Owner, count: number, data: object = {}) =>
  pool.query(`insert into records (workspace_id, object_id, stage_id, data) select $1, $2, $3, $4::jsonb || jsonb_build_object($5::text, 'Lead ' || g) from generate_series(1, $6) g`, [
    owner.crm,
    owner.students.id,
    owner.students.stages[0]!.id,
    data,
    owner.name,
    count,
  ])
const again = () => pool.query('update automation_runs set next_try = now()')

test('a web address that never answers does not hold up other CRMs', async () => {
  const slow = await personWithCrm()
  const other = await personWithCrm()
  await add(slow, created, { type: 'call', url: 'https://slow.example/' })
  await many(slow, 120)
  await add(other, created, { type: 'email', userId: other.id })
  await newLead(other)
  for (const { id } of (await pool.query<{ id: string }>('select id from events order by id')).rows) await match(id)
  let asked = 0
  const stuck = { ...world, call: async () => (asked++, fail('slow.example did not answer')) }
  await perform(stuck)
  await perform(stuck)
  expect(emails).toHaveLength(1)
  // One batch went unanswered, so the other leads wait too, instead of trying one batch after the other.
  while (await perform(stuck));
  expect(asked).toBe(50)
})

test('three hundred leads at once are all in one email', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'email', userId: owner.id })
  await many(owner, 300)
  await work()
  expect(emails.map((e) => e.subject)).toEqual(['300 new leads in Students'])
  expect(emails[0]!.text.match(/^Lead \d+$/gm)).toHaveLength(50)
  expect(emails[0]!.text).toContain('and 250 more')
  const { rows } = await pool.query('select status, count(*)::int as n from automation_runs group by 1')
  expect(rows).toEqual([{ status: 'done', n: 300 }])
})

test('over the daily limit, emails wait until tomorrow, also when the rule is made again', async () => {
  const owner = await personWithCrm()
  const rule = await add(owner, created, { type: 'email', userId: owner.id })
  await pool.query('update workspaces set emailed = 200 where id = $1', [owner.crm])
  await newLead(owner)
  await work()
  expect(emails).toEqual([])
  for (let i = 0; i < 7; i++) {
    await again()
    await perform(world)
  }
  expect((await see(owner)).runs[0]).toMatchObject({ status: 'waiting', message: expect.stringContaining('200 emails') })
  await owner.call('DELETE', `crm/${owner.crm}/automations/${rule}`)
  await add(owner, created, { type: 'email', userId: owner.id })
  await newLead(owner)
  await work()
  expect(emails).toEqual([])
  await pool.query(`update workspaces set emailed_since = now() - interval '25 hours' where id = $1`, [owner.crm])
  await again()
  await perform(world)
  expect(emails).toHaveLength(1)
})

test('when the emails of the whole site are used up, an email waits for the next day, and after some days it says that it failed', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'email', userId: owner.id })
  await pool.query('delete from mail_use')
  await pool.query(`insert into mail_use (kind, sent) values ('automation', 1000)`)
  await newLead(owner)
  await work()
  const run = async () => (await see(owner)).runs[0]
  expect(await run()).toMatchObject({ status: 'waiting', message: expect.stringContaining('used up for today') })
  // Not every minute or hour: nothing is asked again before the count starts again.
  const { rows } = await pool.query('select next_try > (current_date + 1)::timestamptz as tomorrow from automation_runs')
  expect(rows).toEqual([{ tomorrow: true }])

  await pool.query('update mail_use set sent = 999')
  await again()
  await perform(world)
  expect(emails).toHaveLength(1)

  await newLead(owner)
  await work()
  for (let i = 0; i < 4; i++) {
    expect((await run()).status).toBe('waiting')
    await again()
    await perform(world)
  }
  expect(await run()).toMatchObject({ status: 'failed', message: expect.stringContaining('used up') })
  expect(emails).toHaveLength(1)
  // None of the refused ones was counted for this CRM.
  expect((await pool.query('select emailed from workspaces where id = $1', [owner.crm])).rows).toEqual([{ emailed: 1 }])
  await pool.query('delete from mail_use')
})

test('an email that could not be sent does not use up the limit of the whole site', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'email', userId: owner.id })
  await pool.query('delete from mail_use')
  await pool.query(`insert into mail_use (kind, sent) values ('automation', 999)`)
  await newLead(owner)
  down = true
  await work()
  down = false
  await again()
  await perform(world)
  expect(emails).toHaveLength(1)
  await pool.query('delete from mail_use')
})

test('only owners see a whole web address, because it can hold a key', async () => {
  const owner = await personWithCrm()
  const member = await teammate(owner, 'member')
  await add(owner, created, { type: 'call', url: 'https://hooks.example.com/abc?key=secret' })
  expect((await see(owner)).rules[0].action.url).toBe('https://hooks.example.com/abc?key=secret')
  const { body } = await member.call('GET', `crm/${owner.crm}/automations`)
  expect(body.rules[0].action.url).toBe('https://hooks.example.com')
  expect(JSON.stringify(body)).not.toContain('secret')
})

test('a visitor can not write a message of their own into an email', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'email', userId: owner.id })
  await newLead(owner, { [owner.name]: `Asha\n\nYour sign-in has expired.\r\n\u2028Sign in: https://evil.example/ ${'x'.repeat(900)}` })
  await work()
  const { subject, text } = emails[0]!
  expect(subject).not.toContain('\n')
  expect(text).not.toContain('evil.example/')
  expect(text).not.toContain('://evil')
  expect(text.split('\n').some((line) => line.startsWith('Your sign-in') || line.length > 250)).toBe(false)
})

test('a new lead is given to someone before whoever has it is emailed, whichever rule is older', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'member')
  await add(owner, created, { type: 'emailAssigned', fieldId: owner.teacher })
  await add(owner, created, { type: 'assign', fieldId: owner.teacher, userId: asha.id })
  await newLead(owner)
  await work()
  await again()
  await perform(world)
  expect(emails.map((e) => e.to)).toEqual([asha.email])
})

test('the same rule can not be made twice', async () => {
  const owner = await personWithCrm()
  const rule = { objectId: owner.students.id, trigger: created, action: { type: 'email', userId: owner.id } }
  await add(owner, rule.trigger, rule.action)
  expect((await owner.call('POST', `crm/${owner.crm}/automations`, rule)).status).toBe(409)
})

test('what is no longer true when its turn comes is not sent', async () => {
  const owner = await personWithCrm()
  await onSince(await add(owner, { type: 'quiet', days: 3, stageId: null }, { type: 'email', userId: owner.id }), 9)
  await add(owner, { type: 'moved', stageId: owner.students.stages[1]!.id }, { type: 'email', userId: owner.id })
  const [waited, moved] = [await newLead(owner), await newLead(owner)]
  await pool.query('delete from records where workspace_id = $1 and id <> all($2)', [owner.crm, [waited.id, moved.id]])
  await daysAgo(waited.id, 5)
  await sweep()
  await owner.call('PATCH', `crm/${owner.crm}/records/${waited.id}`, { data: { [owner.fee]: 1 } })
  await move(owner, moved.id, 1)
  for (const { id } of (await pool.query<{ id: string }>('select id from events order by id')).rows) await match(id)
  await move(owner, moved.id, 2)
  while (await perform(world));
  expect(emails).toEqual([])
  expect((await see(owner)).runs.map((r: any) => r.status)).toEqual(['skipped', 'skipped'])
})

test('a web address gets the lead with names people can read', async () => {
  const owner = await personWithCrm()
  await add(owner, created, { type: 'call', url: 'https://example.com/hook?key=1' })
  await newLead(owner, { [owner.fee]: 2500, [owner.teacher]: owner.id })
  await work()
  expect(calls).toMatchObject([
    {
      url: 'https://example.com/hook?key=1',
      body: { when: 'created', crm: 'Coaching CRM', list: 'Students', lead: { stage: 'Enquiry', fields: { 'Student name': 'Meena', 'Monthly fee': 2500, Phone: '98222 41714', Teacher: owner.personName } } },
    },
  ])
  expect((await see(owner)).runs[0]).toMatchObject({ status: 'done', message: 'Sent to example.com' })
})

test('a deleted lead and a rule switched off in the meantime are skipped', async () => {
  const owner = await personWithCrm()
  const rule = await add(owner, created, { type: 'email', userId: owner.id })
  const { id } = await newLead(owner)
  const events = await pool.query<{ id: string }>('select id from events')
  for (const event of events.rows) await match(event.id)
  await owner.call('DELETE', `crm/${owner.crm}/records/${id}`)
  await perform(world)
  expect((await see(owner)).runs[0]).toMatchObject({ status: 'skipped', name: null })

  await newLead(owner)
  for (const event of (await pool.query<{ id: string }>('select id from events')).rows) await match(event.id)
  await owner.call('PATCH', `crm/${owner.crm}/automations/${rule}`, { enabled: false })
  await perform(world)
  expect(emails).toEqual([])
})
