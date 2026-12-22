import { afterEach, expect, setSystemTime, test } from 'bun:test'
import coaching from '../test/coaching.json' with { type: 'json' }
import gym from '../test/gym.json' with { type: 'json' }
import { person, personWithCrm, teammate } from '../test/people.ts'
import { app } from './app.ts'
import type { Blueprint, CrmObject } from './blueprint.ts'
import { pool } from './db.ts'
import type { Site } from './site.ts'
import { asVisitor } from './workspace.ts'

afterEach(() => void setSystemTime())

// A visitor has no account. Each call comes from a new address, unless one is given.
async function visit(method: string, path: string, body?: unknown, headers: Record<string, string> = { 'x-forwarded-for': newAddress() }) {
  const response = await app.request(`/api/site/${path}`, { method, headers: { 'content-type': 'application/json', ...headers }, body: body === undefined ? undefined : JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, text, body: text ? JSON.parse(text) : undefined }
}
let visitors = 0
const newAddress = () => `198.51.${100 + Math.floor(++visitors / 250)}.${visitors % 250}`

const changed = (change: (site: typeof coaching.site) => void) => {
  const site = structuredClone(coaching.site)
  change(site)
  return site
}

async function ownerWithSite(design: { crm: unknown; site: unknown } = coaching, published = true) {
  const owner = await person()
  const crm = crypto.randomUUID()
  expect(await owner.call('POST', 'crm', { id: crm, draft: design.crm, site: design.site })).toEqual({ status: 201, body: { id: crm } })
  if (published) expect((await owner.call('PATCH', `crm/${crm}/site`, { published: true })).status).toBe(204)
  const { blueprint } = (await owner.call('GET', `crm/${crm}`)).body as { blueprint: Blueprint }
  const { site, slug } = (await owner.call('GET', `crm/${crm}/site`)).body as { site: Site; slug: string }
  const forms = site.sections.flatMap(({ form }) => form ?? []).map((form) => {
    const object = blueprint.objects.find((o) => o.id === form.objectId)!
    return { ...form, object, path: `${slug}/forms/${form.id}`, field: (name: string) => object.fields.find((f) => f.name === name)!.id }
  })
  const records = async (object: CrmObject) => (await owner.call('GET', `crm/${crm}/records?object=${object.id}`)).body as any[]
  return { ...owner, crm, blueprint, site, slug, forms: forms as [(typeof forms)[0], ...typeof forms], records }
}

test('a saved website is only for the team until an owner publishes it', async () => {
  const owner = await ownerWithSite(coaching, false)
  const { crm, slug, forms: [form] } = owner
  const saved = (await owner.call('GET', `crm/${crm}/site`)).body
  expect(saved).toEqual({ site: expect.objectContaining({ title: 'Bright Steps Coaching' }), slug, published: false, offline: false, logo: null, forms: expect.any(Object) })
  expect(slug).toMatch(/^bright-steps-coaching-[a-z0-9]{8,}$/)

  const hidden = await visit('GET', slug)
  expect(hidden.status).toBe(404)
  expect(await visit('GET', 'no-such-site-1234')).toEqual(hidden)
  expect(await visit('GET', '%00')).toEqual(hidden)
  expect(await visit('POST', form.path, { values: { [form.field('Lead Name')]: 'Riya', [form.field('Phone')]: '98' } })).toEqual(hidden)

  expect((await owner.call('PATCH', `crm/${crm}/site`, { published: true })).status).toBe(204)
  expect((await owner.call('GET', `crm/${crm}/site`)).body).toEqual({ ...saved, published: true })
  const shown = await visit('GET', slug)
  expect(shown.status).toBe(200)
  expect(shown.body.forms).toEqual(saved.forms)

  expect((await owner.call('PATCH', `crm/${crm}/site`, { published: false })).status).toBe(204)
  expect(await visit('GET', slug)).toEqual(hidden)
})

test('visitors see the page and the questions on its forms, and nothing else of the CRM', async () => {
  const site = changed((s) => s.sections.find((x) => x.form)!.form!.fields.push('Teacher'))
  const owner = await ownerWithSite({ crm: coaching.crm, site })
  const [form] = owner.forms
  const { body, text } = await visit('GET', owner.slug)

  expect(Object.keys(body).sort()).toEqual(['forms', 'logo', 'site'])
  expect(Object.keys(body.forms)).toEqual(owner.forms.map((f) => f.id))
  expect(body.forms[form.id].map((f: any) => [f.name, f.type, f.required])).toEqual([
    ['Lead Name', 'text', true], ['Parent Name', 'text', false], ['Phone', 'phone', true], ['Child Class', 'choice', false], ['Subject', 'choice', false], ['Demo Date', 'date', false],
  ])
  expect(Object.keys(body.forms[form.id][0]).sort()).toEqual(['id', 'name', 'options', 'required', 'type'])
  expect(body.site.sections.find((s: any) => s.form).form).toEqual({ id: form.id, button: 'Book Demo' })
  expect(body.site.sections.map((s: any) => s.heading)).toEqual(site.sections.map((s) => s.heading))

  // The database ids and names of everything that is not on a form.
  const asked = new Set(owner.forms.flatMap((f) => f.fieldIds))
  const internal = [owner.crm, owner.id, owner.name, owner.email, coaching.crm.name, 'recordType']
  for (const object of owner.blueprint.objects) {
    internal.push(object.id, object.name, object.plural, ...object.stages.map((s) => s.id))
    for (const field of object.fields) if (!asked.has(field.id) || field.type === 'person') internal.push(field.id)
  }
  internal.push('"Teacher"', 'Reminder Sent', 'Demo Outcome', 'Agreement Signed', 'New Lead')
  expect(internal.filter((secret) => text.includes(secret))).toEqual([])
})

test('a sent form becomes one record in the first stage of the right list', async () => {
  const owner = await ownerWithSite()
  const form = owner.forms[2]!
  expect(form.object.name).toBe('School Workshop Lead')
  const before = await owner.records(form.object)
  const values = { [form.field('Lead Name')]: ' Asha ', [form.field('School Name')]: "'); drop table records; --", [form.field('Email')]: 'asha@example.com', [form.field('Phone')]: '' }
  expect(await visit('POST', form.path, { values, website: '' })).toEqual({ status: 201, text: '', body: undefined })

  const after = await owner.records(form.object)
  expect(after).toHaveLength(before.length + 1)
  expect(after[0]).toEqual({
    id: expect.any(String),
    stageId: form.object.stages[0]!.id,
    data: { [form.field('Lead Name')]: 'Asha', [form.field('School Name')]: "'); drop table records; --", [form.field('Email')]: 'asha@example.com' },
  })
})

test('a filled in trap looks like success and saves nothing', async () => {
  const owner = await ownerWithSite()
  const [form] = owner.forms
  const before = await owner.records(form.object)
  const values = { [form.field('Lead Name')]: 'Robot', [form.field('Phone')]: '98' }
  const real = await visit('POST', form.path, { values })
  for (const website of ['https://spam.example', ' ', ['x']]) {
    expect(await visit('POST', form.path, { values, website })).toEqual(real)
    expect(await visit('POST', form.path, { values: {}, website })).toEqual(real)
  }
  expect(await owner.records(form.object)).toHaveLength(before.length + 1)
})

test('wrong answers are refused field by field, and nothing is saved', async () => {
  const owner = await ownerWithSite()
  const [form] = owner.forms
  const before = await owner.records(form.object)
  const [name, phone, klass, date, fee] = ['Lead Name', 'Phone', 'Child Class', 'Demo Date', 'Monthly Fee'].map(form.field) as [string, string, string, string, string]
  const send = async (values: unknown) => (await visit('POST', form.path, { values })) as { status: number; body: { message: string; fields: Record<string, string> } }

  const wrong = await send({ [name]: ' ', [klass]: 'Class 99', [date]: '2026-02-31' })
  expect(wrong.status).toBe(400)
  expect(wrong.body).toEqual({
    message: 'Please check the marked fields.',
    fields: { [name]: 'Lead Name is required', [phone]: expect.stringContaining('phone'), [klass]: 'Choose one of the options', [date]: 'Enter a real date' },
  })
  expect((await send({ [name]: 'Riya', [phone]: ' \0' })).body.fields).toEqual({ [phone]: expect.any(String) })
  expect((await send({ [name]: 'Riya', [phone]: 'x'.repeat(41) })).body.fields).toEqual({ [phone]: 'Use 40 characters or fewer' })
  // Real fields of the CRM that are not on the form, and fields that hold teammates.
  for (const other of [fee, form.field('Teacher'), form.object.stages[1]!.id, 'nope']) {
    expect((await send({ [name]: 'Riya', [phone]: '98', [other]: owner.id })).body.fields).toEqual({ [other]: 'This field does not exist' })
  }
  for (const nonsense of [undefined, null, 5, [], 'x']) expect((await send(nonsense)).status).toBe(400)
  expect((await visit('POST', form.path)).status).toBe(400)
  expect((await visit('POST', form.path, { values: { [name]: 'x'.repeat(65 * 1024), [phone]: '98' } })).status).toBe(413)
  expect(await owner.records(form.object)).toEqual(before)
})

test('with a phone and an email on the form, either one will do', async () => {
  const owner = await ownerWithSite()
  const form = owner.forms[2]!
  const [name, phone, email] = ['Lead Name', 'Phone', 'Email'].map(form.field) as [string, string, string]
  const { forms } = (await visit('GET', owner.slug)).body
  expect(forms[form.id].filter((f: any) => f.required).map((f: any) => f.id)).toEqual([name])
  expect(Object.keys((await visit('POST', form.path, { values: { [name]: 'Asha' } })).body.fields).sort()).toEqual([phone, email].sort())
  for (const way of [{ [phone]: '98' }, { [email]: 'a@b.in' }]) expect((await visit('POST', form.path, { values: { [name]: 'Asha', ...way } })).status).toBe(201)
})

test('a form that forgot the name asks for it anyway, and one with no phone or email can be sent', async () => {
  const site = changed((s) => void (s.sections.find((x) => x.form)!.form!.fields = ['Subject', 'Subject', 'Teacher']))
  const owner = await ownerWithSite({ crm: coaching.crm, site })
  const [form] = owner.forms
  const { forms } = (await visit('GET', owner.slug)).body
  expect(forms[form.id].map((f: any) => [f.name, f.required])).toEqual([['Lead Name', true], ['Subject', false]])
  expect((await visit('POST', form.path, { values: { [form.field('Lead Name')]: 'Riya' } })).status).toBe(201)
})

test('a form only works on its own website', async () => {
  const [a, b] = [await ownerWithSite(), await ownerWithSite()]
  const [form] = a.forms
  const values = { [form.field('Lead Name')]: 'Riya', [form.field('Phone')]: '98' }
  const missing = await visit('POST', `${b.slug}/forms/${crypto.randomUUID()}`, { values })
  expect(missing.status).toBe(404)
  expect(await visit('POST', `${b.slug}/forms/${form.id}`, { values })).toEqual(missing)
  expect(await visit('POST', `${b.slug}/forms/nope`, { values })).toEqual(missing)
  expect((await visit('GET', b.slug)).text).not.toContain(form.id)
})

test('one visitor can send ten forms in ten minutes, others are not held up', async () => {
  const owner = await ownerWithSite()
  const [form] = owner.forms
  const start = Date.now()
  const before = (await owner.records(form.object)).length
  const good = { values: { [form.field('Lead Name')]: 'Riya', [form.field('Phone')]: '98' } }
  // The last address that is not this machine counts. Whatever comes before it can be made up.
  let made = 0
  const send = (address: string, body: object = good) => visit('POST', form.path, body, { 'x-forwarded-for': `10.0.0.${++made}, ${address}, 127.0.0.1` })
  const [mine, other] = [newAddress(), newAddress()]
  // Mistakes don't count.
  for (let i = 0; i < 12; i++) expect((await send(mine, { values: {} })).status).toBe(400)
  const many = await Promise.all(Array.from({ length: 12 }, () => send(mine)))
  expect(many.map((r) => r.status).sort()).toEqual([...Array(10).fill(201), 429, 429])
  expect(many.find((r) => r.status === 429)!.body.message).toContain('10 minutes')
  expect((await send(other)).status).toBe(201)

  setSystemTime(start + 9 * 60_000)
  expect((await send(mine)).status).toBe(429)
  setSystemTime(Date.now() + 2 * 60_000)
  expect((await send(mine)).status).toBe(201)
  setSystemTime()
  expect(await owner.records(form.object)).toHaveLength(before + 12)
})

test('visitors without an address share one counter', async () => {
  const owner = await ownerWithSite()
  const [form] = owner.forms
  const good = { values: { [form.field('Lead Name')]: 'Riya', [form.field('Phone')]: '98' } }
  const sent = await Promise.all(Array.from({ length: 11 }, () => visit('POST', form.path, good, {})))
  expect(sent.filter((r) => r.status === 429)).toHaveLength(1)
})

test('a website takes 200 forms a day, and each website has its own count', async () => {
  const [owner, other] = [await ownerWithSite(), await ownerWithSite()]
  const send = ({ forms: [form] }: typeof owner) => visit('POST', form.path, { values: { [form.field('Lead Name')]: 'Riya', [form.field('Phone')]: '98' } })
  // The count is in the database, so this is also what a restarted API finds.
  await pool.query('update sites set sent = 198 where workspace_id = $1', [owner.crm])
  const four = await Promise.all([send(owner), send(owner), send(owner), send(owner)])
  expect(four.map((r) => r.status).sort()).toEqual([201, 201, 429, 429])
  expect(four.find((r) => r.status === 429)!.body.message).toContain('tomorrow')
  expect((await send(other)).status).toBe(201)

  await pool.query(`update sites set sent_since = now() - interval '25 hours' where workspace_id = $1`, [owner.crm])
  expect((await send(owner)).status).toBe(201)
  expect((await pool.query('select sent from sites where workspace_id = $1', [owner.crm])).rows).toEqual([{ sent: 1 }])
})

test('everyone on the team can see the website, only an owner can publish it, strangers get nothing', async () => {
  const owner = await ownerWithSite(coaching, false)
  const path = `crm/${owner.crm}/site`
  const saved = await owner.call('GET', path)
  for (const role of ['member', 'viewer']) {
    const someone = await teammate(owner, role)
    expect(await someone.call('GET', path)).toEqual(saved)
    expect((await someone.call('PATCH', path, { published: true })).status).toBe(403)
  }
  const stranger = await ownerWithSite()
  expect((await stranger.call('GET', path)).status).toBe(404)
  expect((await stranger.call('PATCH', path, { published: true })).status).toBe(404)
  for (const wrong of [{}, { published: 'yes' }, { slug: 'mine' }, undefined]) expect((await owner.call('PATCH', path, wrong)).status).toBe(400)
  expect(await owner.call('GET', path)).toEqual(saved)
})

test('a CRM without a website has none to see or publish', async () => {
  const owner = await personWithCrm()
  expect((await owner.call('GET', `crm/${owner.crm}/site`)).status).toBe(404)
  expect((await owner.call('PATCH', `crm/${owner.crm}/site`, { published: true })).status).toBe(404)
  expect((await owner.call('GET', 'crm/nope/site')).status).toBe(404)
})

test('a website that does not fit its CRM is refused, and the CRM is not saved either', async () => {
  const owner = await person()
  const save = (site: unknown) => owner.call('POST', 'crm', { id: crypto.randomUUID(), draft: coaching.crm, site })
  const unknownField = await save(changed((s) => s.sections.find((x) => x.form)!.form!.fields.push('Shoe size')))
  expect(unknownField.status).toBe(400)
  expect(unknownField.body.message).toContain('Book a Free Demo Class')
  expect((await save(gym.site)).status).toBe(400)
  expect((await save(changed((s) => void (s.colour = 'red;}</style>')))).status).toBe(400)
  expect((await save({ ...coaching.site, script: 'alert(1)' })).status).toBe(400)
  expect((await owner.call('GET', 'crm')).body).toEqual([])
})

test('saving again changes nothing, and the same title twice makes two addresses', async () => {
  const owner = await ownerWithSite()
  const before = await owner.call('GET', `crm/${owner.crm}/site`)
  expect((await owner.call('POST', 'crm', { id: owner.crm, draft: gym.crm, site: gym.site })).status).toBe(200)
  expect(await owner.call('GET', `crm/${owner.crm}/site`)).toEqual(before)
  expect((await ownerWithSite()).slug).not.toBe(owner.slug)
})

test('addresses are made of plain letters, digits and dashes', async () => {
  for (const [title, start] of [
    ['Café & Bar 24/7!', 'cafe-bar-24-7'],
    ['शर्मा कोचिंग', 'site'],
    ['!!!', 'site'],
    [`${'a'.repeat(39)} bcd`, 'a'.repeat(39)],
    ['x'.repeat(80), 'x'.repeat(40)],
  ] as const) {
    const { slug } = await ownerWithSite({ crm: coaching.crm, site: { ...coaching.site, title } }, false)
    expect(slug.replace(/-[a-z0-9]+$/, '')).toBe(start)
    expect(slug).toMatch(/^[a-z0-9-]+-[a-z0-9]{8,}$/)
  }
})

test('signed out people get nothing but the public pages', async () => {
  const { crm } = await ownerWithSite()
  for (const method of ['GET', 'PATCH']) expect((await app.request(`/api/crm/${crm}/site`, { method })).status).toBe(401)
})

// These skip our own checks on purpose: the database alone must hold visitors back.
test('the database lets a visitor add to one CRM, and nothing else', async () => {
  const [a, b] = [await ownerWithSite(), await ownerWithSite()]
  const { object } = a.forms[0]
  const before = [await a.records(object), await b.records(b.forms[0].object)]
  const add = (crm: string, returning = '') => `insert into records (workspace_id, object_id, data) values ('${crm}', '${object.id}', '{}') ${returning}`
  const refused = (sql: string) => expect(asVisitor(a.crm, (db) => db.query(sql)).then(() => `allowed: ${sql}`)).rejects.toThrow(/row-level security|permission denied/)

  const { rows: tables } = await pool.query<{ name: string }>(`select quote_ident(table_name) as name from information_schema.tables where table_schema = 'public'`)
  expect(tables.length).toBeGreaterThan(12)
  for (const { name } of tables) {
    await refused(`select 1 from ${name}`)
    await refused(`delete from ${name}`)
    await refused(`truncate ${name} cascade`)
    if (name !== 'records') await refused(`insert into ${name} default values`)
  }
  await refused(`update records set data = '{}'`)
  await refused(`update sites set published = true`)
  await refused(`update members set role = 'owner'`)
  await refused(add(a.crm, 'returning id'))
  await refused(add(b.crm))
  await refused(`insert into records (id, workspace_id, object_id, data) values ('${before[0]![0].id}', '${a.crm}', '${object.id}', '{}') on conflict (id) do update set data = '{"x":1}'`)
  expect([await a.records(object), await b.records(b.forms[0].object)]).toEqual(before as any[])

  await asVisitor(a.crm, (db) => db.query(add(a.crm)))
  expect(await a.records(object)).toHaveLength(before[0]!.length + 1)
})

test('nothing stays switched on for the next request on the same connection', async () => {
  const { crm } = await ownerWithSite()
  const pid = async (db: Pick<typeof pool, 'query'>) => (await db.query(`select pg_backend_pid() as pid`)).rows[0].pid
  for (const fails of [false, true]) {
    let used = 0
    await asVisitor(crm, async (db) => {
      used = await pid(db)
      expect((await db.query('select current_user as me')).rows).toEqual([{ me: 'crm_visitor' }])
      if (fails) await db.query('select 1 from records')
    }).catch(() => {})
    const clients = await Promise.all(Array.from({ length: pool.totalCount }, () => pool.connect()))
    try {
      const pids = await Promise.all(clients.map(pid))
      const { rows } = await clients[pids.indexOf(used)]!.query(`select current_user = session_user as own_role, coalesce(current_setting('app.workspace_id', true), '') as crm`)
      expect(rows).toEqual([{ own_role: true, crm: '' }])
    } finally {
      for (const client of clients) client.release()
    }
  }
})
