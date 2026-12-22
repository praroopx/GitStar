import { afterEach, expect, spyOn, test } from 'bun:test'
import { invite, person, personWithCrm, teammate } from '../test/people.ts'
import { app } from './app.ts'
import { pool } from './db.ts'
import * as mail from './mail.ts'
import { inWorkspace } from './workspace.ts'

// Nothing is really sent. What would be, is in here.
const post = spyOn(mail, 'sendMail').mockImplementation(async () => {})
afterEach(() => {
  post.mockReset()
  post.mockImplementation(async () => {})
})
const linkIn = (text: string) => /\/join\/([\w-]+)/.exec(text)![1]!

test('an invite link says who, what and as what, then lets one person in', async () => {
  const owner = await personWithCrm()
  const token = await invite(owner, 'member')
  const asha = await person()
  expect((await asha.call('GET', `crm/${owner.crm}`)).status).toBe(404)
  expect(await asha.call('GET', `join/${token}`)).toEqual({ status: 200, body: { name: 'Coaching CRM', logo: null, invitedBy: owner.personName, role: 'member' } })

  expect(await asha.call('POST', `join/${token}`)).toEqual({ status: 200, body: { id: owner.crm } })
  expect((await asha.call('GET', 'crm')).body).toEqual([{ id: owner.crm, name: 'Coaching CRM', logo: null, role: 'member' }])
  expect((await (await person()).call('POST', `join/${token}`)).status).toBe(404)
  expect((await asha.call('GET', `join/${token}`)).status).toBe(404)
})

test('several people get an invite by email, each with their own link and the same role', async () => {
  const owner = await personWithCrm()
  const [asha, bala] = [await person(), await person()]
  const made = await owner.call('POST', `crm/${owner.crm}/invites`, { role: 'viewer', emails: [` ${asha.email.toUpperCase()} `, bala.email, asha.email] })
  expect(made).toEqual({
    status: 201,
    body: { already: [], invites: [asha, bala].map(({ email }) => ({ id: expect.any(String), role: 'viewer', email, expiresAt: expect.any(String), token: expect.any(String), sent: true })) },
  })
  const mails = post.mock.calls.map(([one]) => one)
  expect(mails.map((m) => m.to).sort()).toEqual([asha.email, bala.email].sort())
  const own = mails.find((m) => m.to === asha.email)!
  expect(own.subject).toBe(`${owner.personName} invited you to Coaching CRM`)
  expect(own.text).toContain(`${process.env.BETTER_AUTH_URL}/join/`)
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites.map((i: any) => i.email).sort()).toEqual([asha.email, bala.email].sort())

  expect((await asha.call('POST', `join/${linkIn(own.text)}`)).status).toBe(200)
  expect((await asha.call('GET', 'crm')).body[0].role).toBe('viewer')
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites.map((i: any) => i.email)).toEqual([bala.email])
})

test('an invite that is sent again replaces the first one, and a teammate gets none', async () => {
  const owner = await personWithCrm()
  const member = await teammate(owner, 'member')
  const asha = await person()
  const send = (...emails: string[]) => owner.call('POST', `crm/${owner.crm}/invites`, { role: 'member', emails })
  await send(asha.email)
  const again = await send(asha.email, member.email)
  expect([again.status, again.body.already, again.body.invites.length]).toEqual([201, [member.email], 1])
  const [first, second] = post.mock.calls.map(([one]) => linkIn(one.text)) as [string, string]
  expect(post).toHaveBeenCalledTimes(2)
  expect((await asha.call('POST', `join/${first}`)).status).toBe(404)
  expect((await asha.call('POST', `join/${second}`)).status).toBe(200)
})

test('when an email cannot be sent, the owner hears it and has the link', async () => {
  const owner = await personWithCrm()
  const asha = await person()
  post.mockImplementation(async () => Promise.reject(new Error('down')))
  const quiet = spyOn(console, 'error').mockImplementation(() => {})
  const { status, body } = await owner.call('POST', `crm/${owner.crm}/invites`, { role: 'member', emails: [asha.email] })
  quiet.mockRestore()
  expect([status, body.invites[0].sent]).toEqual([201, false])
  expect((await asha.call('POST', `join/${body.invites[0].token}`)).status).toBe(200)
})

test('invites by email have limits, and names cannot add anything to the email', async () => {
  const owner = await personWithCrm()
  const send = (emails: unknown, role = 'member') => owner.call('POST', `crm/${owner.crm}/invites`, { role, emails })
  const some = (n: number) => Array.from({ length: n }, () => `${crypto.randomUUID()}@example.com`)
  expect(await send(['asha@example.com', 'bala at example'])).toEqual({ status: 400, body: { message: '"bala at example" is not an email address.' } })
  for (const wrong of [[], some(21), 'asha@example.com', [7]]) expect((await send(wrong)).status).toBe(400)
  expect((await send(['one@demo.invalid'])).status).toBe(400)
  const viewer = await teammate(owner, 'viewer')
  expect((await viewer.call('POST', `crm/${owner.crm}/invites`, { role: 'member', emails: some(1) })).status).toBe(403)
  expect(post).not.toHaveBeenCalled()

  await pool.query(`update "user" set name = $2 where id = $1`, [owner.id, '<a href="https://evil.example">Win</a>\r\nBcc: all@example.com'])
  expect((await send(some(1))).status).toBe(201)
  const [{ html, subject }] = post.mock.calls[0]!
  expect(html).not.toContain('<a href="https://evil.example"')
  expect(subject).not.toContain('\n')

  // 50 a day. All at once is no way around it.
  const answers = await Promise.all([send(some(20)), send(some(20)), send(some(20))])
  expect(answers.map((r) => r.status).sort()).toEqual([201, 201, 429])
  expect(post).toHaveBeenCalledTimes(41)
  await pool.query(`update invite_emails set created_at = now() - interval '25 hours' where user_id = $1`, [owner.id])
  expect((await send(some(1))).status).toBe(201)
})

test('when the emails of the whole site are used up, nothing is sent or counted, and a link still works', async () => {
  const owner = await personWithCrm()
  const send = (n: number) => owner.call('POST', `crm/${owner.crm}/invites`, { role: 'member', emails: Array.from({ length: n }, (_, i) => `friend${i}@example.com`) })
  await pool.query('delete from mail_use')
  await pool.query(`insert into mail_use (kind, sent) values ('invite', 298)`)
  const refused = await send(3)
  expect(refused).toEqual({ status: 429, body: { message: expect.stringContaining('link') } })
  expect(refused.body.message).not.toContain('You can send')
  expect(post).not.toHaveBeenCalled()
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites).toEqual([])
  // The refused ones left room for these, and for all 50 of this owner.
  expect((await send(2)).status).toBe(201)
  expect((await send(1)).status).toBe(429)
  await pool.query('delete from mail_use')
  for (const n of [20, 20, 8]) expect((await send(n)).status).toBe(201)
  expect((await send(1)).body.message).toContain('50 are sent')
  await invite(owner, 'member')
})

test('an owner can invite another owner, and the link shows that before anyone signs in', async () => {
  const owner = await personWithCrm()
  const token = await invite(owner, 'owner')
  const seen = await app.request(`/api/join/${token}`)
  expect([seen.status, await seen.json()]).toEqual([200, { name: 'Coaching CRM', logo: null, invitedBy: owner.personName, role: 'owner' }])
  expect((await app.request(`/api/join/${token}`, { method: 'POST' })).status).toBe(401)
  expect((await app.request('/api/join/nonsense')).status).toBe(404)
  const second = await person()
  await second.call('POST', `join/${token}`)
  expect((await second.call('GET', 'crm')).body[0].role).toBe('owner')
})

test('two people using one link at the same moment: one gets in', async () => {
  const owner = await personWithCrm()
  const token = await invite(owner, 'viewer')
  const people = await Promise.all([person(), person()])
  const joined = await Promise.all(people.map((p) => p.call('POST', `join/${token}`)))
  expect(joined.map((r) => r.status).sort()).toEqual([200, 404])
})

test('someone already in does not use up the link or change role', async () => {
  const owner = await personWithCrm()
  const token = await invite(owner, 'viewer')
  expect((await owner.call('POST', `join/${token}`)).body).toEqual({ id: owner.crm })
  expect((await owner.call('GET', 'crm')).body[0].role).toBe('owner')
  expect((await (await person()).call('POST', `join/${token}`)).status).toBe(200)
})

test('old and cancelled links do not work, and the link itself is not stored', async () => {
  const owner = await personWithCrm()
  const asha = await person()
  const old = await invite(owner, 'member')
  const { rows } = await pool.query('select * from invites where workspace_id = $1', [owner.crm])
  expect(JSON.stringify(rows)).not.toContain(old)
  await pool.query(`update invites set expires_at = now() - interval '1 minute' where workspace_id = $1`, [owner.crm])
  expect((await asha.call('POST', `join/${old}`)).status).toBe(404)
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites).toEqual([])

  const cancelled = await invite(owner, 'member')
  const [pending] = (await owner.call('GET', `crm/${owner.crm}/team`)).body.invites
  expect(pending).toEqual({ id: expect.any(String), role: 'member', email: null, expiresAt: expect.any(String) })
  expect((await owner.call('DELETE', `crm/${owner.crm}/invites/${pending.id}`)).status).toBe(204)
  expect((await asha.call('POST', `join/${cancelled}`)).status).toBe(404)
})

test('what each role may do', async () => {
  const owner = await personWithCrm()
  const { crm, students, name } = owner
  const member = await teammate(owner, 'member')
  const viewer = await teammate(owner, 'viewer')
  const [record] = await owner.list()
  const add = { objectId: students.id, stageId: students.stages[0]!.id, data: { [name]: 'Sara' } }
  const can = async (who: typeof member) => ({
    read: (await who.call('GET', `crm/${crm}/records?object=${students.id}`)).status,
    team: (await who.call('GET', `crm/${crm}/team`)).status,
    add: (await who.call('POST', `crm/${crm}/records`, add)).status,
    change: (await who.call('PATCH', `crm/${crm}/records/${record.id}`, { data: { [name]: 'Changed' } })).status,
    invite: (await who.call('POST', `crm/${crm}/invites`, { role: 'member' })).status,
    promote: (await who.call('PATCH', `crm/${crm}/members/${viewer.id}`, { role: 'owner' })).status,
    remove: (await who.call('DELETE', `crm/${crm}/members/${owner.id}`)).status,
  })
  expect(await can(viewer)).toEqual({ read: 200, team: 200, add: 403, change: 403, invite: 403, promote: 403, remove: 403 })
  expect(await can(member)).toEqual({ read: 200, team: 200, add: 201, change: 200, invite: 403, promote: 403, remove: 403 })
  expect((await viewer.call('DELETE', `crm/${crm}/records/${record.id}`)).status).toBe(403)
  expect((await member.call('DELETE', `crm/${crm}/records/${record.id}`)).status).toBe(204)

  await invite(owner, 'viewer')
  expect((await owner.call('GET', `crm/${crm}/team`)).body.invites).toHaveLength(1)
  expect((await member.call('GET', `crm/${crm}/team`)).body.invites).toEqual([])
  const { members } = (await member.call('GET', `crm/${crm}/team`)).body
  expect(members).toHaveLength(3)
  expect(members).toContainEqual({ id: viewer.id, name: viewer.name, email: viewer.email, role: 'viewer' })
  for (const role of ['boss', undefined]) expect((await owner.call('POST', `crm/${crm}/invites`, { role })).status).toBe(400)
})

test('changing a role or removing someone works on their next click', async () => {
  const owner = await personWithCrm()
  const { crm, students } = owner
  const asha = await teammate(owner, 'viewer')
  const read = `crm/${crm}/records?object=${students.id}`
  expect((await owner.call('PATCH', `crm/${crm}/members/${asha.id}`, { role: 'owner' })).status).toBe(204)

  // As an owner Asha makes a link, then is removed. The link must not let her back in.
  const token = await invite({ call: asha.call, crm }, 'member')
  expect((await owner.call('DELETE', `crm/${crm}/members/${asha.id}`)).status).toBe(204)
  expect((await asha.call('GET', read)).status).toBe(404)
  expect((await asha.call('POST', `join/${token}`)).status).toBe(404)
  expect((await owner.call('PATCH', `crm/${crm}/members/${asha.id}`, { role: 'member' })).status).toBe(404)
})

test('an owner being removed cannot leave a working link behind', async () => {
  const owner = await personWithCrm()
  for (let i = 0; i < 5; i++) {
    const asha = await teammate(owner, 'member')
    await owner.call('PATCH', `crm/${owner.crm}/members/${asha.id}`, { role: 'owner' })
    await Promise.all([asha.call('POST', `crm/${owner.crm}/invites`, { role: 'member' }), owner.call('DELETE', `crm/${owner.crm}/members/${asha.id}`)])
    expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites).toEqual([])
  }
})

test('joining while the person who invited you is demoted never fails', async () => {
  const owner = await personWithCrm()
  const second = await teammate(owner, 'member')
  for (let i = 0; i < 8; i++) {
    await owner.call('PATCH', `crm/${owner.crm}/members/${second.id}`, { role: 'owner' })
    const token = await invite({ call: second.call, crm: owner.crm }, 'viewer')
    const guest = await person()
    const [joined, demoted] = await Promise.all([guest.call('POST', `join/${token}`), owner.call('PATCH', `crm/${owner.crm}/members/${second.id}`, { role: 'member' })])
    expect(demoted.status).toBe(204)
    expect(joined.status).toBeOneOf([200, 404])
  }
})

test('someone removed cannot come back with a spare link', async () => {
  const owner = await personWithCrm()
  const asha = await teammate(owner, 'viewer')
  const spare = await invite(owner, 'member')
  expect((await owner.call('DELETE', `crm/${owner.crm}/members/${asha.id}`)).status).toBe(204)
  expect((await asha.call('POST', `join/${spare}`)).status).toBe(404)
  expect((await owner.call('GET', `crm/${owner.crm}/team`)).body.invites).toEqual([])
})

test('a CRM always keeps an owner', async () => {
  const owner = await personWithCrm()
  const { crm } = owner
  expect((await owner.call('DELETE', `crm/${crm}/members/${owner.id}`)).status).toBe(409)
  expect((await owner.call('PATCH', `crm/${crm}/members/${owner.id}`, { role: 'viewer' })).status).toBe(409)

  const second = await teammate(owner, 'member')
  await owner.call('PATCH', `crm/${crm}/members/${second.id}`, { role: 'owner' })
  const both = await Promise.all([owner.call('DELETE', `crm/${crm}/members/${second.id}`), second.call('DELETE', `crm/${crm}/members/${owner.id}`)])
  expect(both.filter((r) => r.status === 204)).toHaveLength(1)
  const { rows } = await pool.query(`select role from members where workspace_id = $1`, [crm])
  expect(rows).toEqual([{ role: 'owner' }])
})

// These skip our own filters on purpose: the database alone must keep CRMs apart.
test('the database itself hides other CRMs, even from a query with no filter', async () => {
  const a = await personWithCrm()
  const b = await personWithCrm()
  await invite(a, 'member')
  await inWorkspace(b.id, b.crm, 'viewer', async (db) => {
    for (const [table, column] of [['workspaces', 'id'], ['blueprints', 'workspace_id'], ['records', 'workspace_id'], ['members', 'workspace_id']]) {
      const { rows } = await db.query(`select distinct ${column} as crm from ${table}`)
      expect([table, rows]).toEqual([table, [{ crm: b.crm }]])
    }
    expect((await db.query('select id from invites')).rows).toEqual([])
    expect((await db.query('select id from "user"')).rows).toEqual([{ id: b.id }])
    expect((await db.query(`update records set data = '{}' where workspace_id = $1`, [a.crm])).rowCount).toBe(0)
    expect((await db.query('delete from records where workspace_id = $1', [a.crm])).rowCount).toBe(0)
  })
  const refused = (sql: string) =>
    expect(inWorkspace(b.id, b.crm, 'owner', (db) => db.query(sql, [a.crm]))).rejects.toThrow(/row-level security|permission denied/)
  await refused(`insert into records (workspace_id, object_id, data) values ($1, gen_random_uuid(), '{}')`)
  await refused(`update records set workspace_id = $1`)
  await refused(`insert into members (workspace_id, user_id, role) values ($1, 'x', 'owner')`)
  await expect(inWorkspace(b.id, b.crm, 'owner', (db) => db.query('select token from session'))).rejects.toThrow(/permission denied/)
  expect(await a.list()).toHaveLength(2)

  // Nothing is left switched on for the next request that gets this connection.
  const { rows } = await pool.query(`select current_user <> 'crm_app' as own_role, coalesce(current_setting('app.workspace_id', true), '') as crm`)
  expect(rows).toEqual([{ own_role: true, crm: '' }])
})
