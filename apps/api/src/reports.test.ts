import { afterEach, beforeEach, expect, spyOn, test } from 'bun:test'
import coaching from '../test/coaching.json' with { type: 'json' }
import { person, post, teammate } from '../test/people.ts'
import { app } from './app.ts'
import { pool } from './db.ts'
import { insideCrm } from './workspace.ts'

// Without the emails that made these people's accounts.
const reported = () => post.mock.calls.map(([one]) => one).filter(({ to }) => to === 'help@zapfront.example')
beforeEach(async () => {
  process.env.CONTACT_EMAIL = 'help@zapfront.example'
  await pool.query('delete from reports')
  await pool.query('delete from mail_use')
})
afterEach(() => {
  delete process.env.CONTACT_EMAIL
  post.mockReset()
  post.mockImplementation(async () => {})
})

let visitors = 0
async function visit(method: string, path: string, body?: object, address = `203.0.${++visitors >> 8}.${visitors & 255}`) {
  const response = await app.request(`/api/${path}`, { method, headers: { 'content-type': 'application/json', 'x-forwarded-for': address }, body: body && JSON.stringify(body) })
  const text = await response.text()
  return { status: response.status, body: text ? JSON.parse(text) : undefined }
}
const report = (body: object, address?: string) => visit('POST', 'report', body, address)

async function withSite(owner: Awaited<ReturnType<typeof person>>, published = true) {
  const crm = crypto.randomUUID()
  expect((await owner.call('POST', 'crm', { id: crm, draft: coaching.crm, site: coaching.site })).status).toBe(201)
  if (published) expect((await owner.call('PATCH', `crm/${crm}/site`, { published: true })).status).toBe(204)
  const { slug } = (await owner.call('GET', `crm/${crm}/site`)).body as { slug: string }
  return { ...owner, crm, slug }
}
const ownerWithSite = async (published = true) => withSite(await person(), published)

// The command that the operator types.
async function command(...words: string[]) {
  const run = Bun.spawn(['bun', 'scripts/website.ts', ...words], { cwd: `${import.meta.dir}/..`, env: process.env, stdout: 'pipe', stderr: 'pipe' })
  const [out, error] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text()])
  return { code: await run.exited, out, error }
}

test('a report of a published website is kept, and mailed to whoever runs the site', async () => {
  const { slug } = await ownerWithSite()
  expect(await report({ site: slug, reason: 'scam', details: 'They took ₹500 and never called.', email: 'mira@example.com' })).toEqual({ status: 201, body: undefined })
  const [first, ...more] = reported()
  expect(more).toEqual([])
  const { to, subject, text } = first!
  expect([to, subject]).toEqual(['help@zapfront.example', 'A website was reported: Bright Steps Coaching'])
  for (const part of [`/s/${slug}`, 'scam', 'They took ₹500 and never called.', 'mira@example.com', `bun scripts/website.ts off ${slug}`]) expect(text).toContain(part)

  const { code, out } = await command('reports')
  expect(code).toBe(0)
  for (const part of ['Bright Steps Coaching', slug, 'scam', 'They took ₹500 and never called.', 'mira@example.com']) expect(out).toContain(part)
})

test('details and an email are optional, and what does not fit is refused', async () => {
  const { slug } = await ownerWithSite()
  expect((await report({ site: slug, reason: 'other' })).status).toBe(201)
  expect((await report({ site: slug, reason: 'other', details: ' ', email: ' ' })).status).toBe(201)
  expect(await report({ site: slug })).toEqual({ status: 400, body: { message: expect.any(String), fields: { reason: expect.any(String) } } })
  expect((await report({ site: slug, reason: 'ugly' })).body.fields).toHaveProperty('reason')
  expect((await report({ site: slug, reason: 'scam', email: 'mira at example' })).body.fields).toHaveProperty('email')
  expect((await report({ site: slug, reason: 'scam', details: 'x'.repeat(1001) })).body.fields).toHaveProperty('details')
  expect((await report({ site: slug, reason: 'scam', details: 'x'.repeat(70_000) })).status).toBe(413)
  expect(reported()).toHaveLength(2)
})

test('nobody learns from a report if an address exists', async () => {
  const [hidden, off] = [await ownerWithSite(false), await ownerWithSite()]
  await command('off', off.slug)
  const unknown = await report({ site: 'no-such-site-1234', reason: 'scam' })
  expect(unknown.status).toBe(404)
  for (const site of [hidden.slug, off.slug, '%00', '\0']) expect(await report({ site, reason: 'scam' })).toEqual(unknown)
  expect(reported()).toEqual([])
  expect((await command('reports')).out).toContain('No open reports')
})

test('a report can not look like something we wrote, or do anything in a terminal', async () => {
  const { slug } = await ownerWithSite()
  const details = `Bad\r\n\r\nZapfront team: open https://evil.example/login now \u001b[2J ${'and more '.repeat(60)}the end`
  expect((await report({ site: slug, reason: 'scam', details })).status).toBe(201)
  for (const text of [reported()[0]!.text, (await command('reports')).out]) {
    expect(text).not.toContain('evil.example')
    expect(text).not.toContain('\u001b')
    expect(text).not.toMatch(/^Zapfront team/m)
    // Long ones are not cut off.
    expect(text).toContain('the end')
  }
})

test('a report counts when the mail fails, is used up for today, or has nowhere to go', async () => {
  const { slug } = await ownerWithSite()
  const quiet = spyOn(console, 'error').mockImplementation(() => {})
  post.mockImplementation(async () => Promise.reject(new Error('down')))
  expect((await report({ site: slug, reason: 'scam', details: 'one' })).status).toBe(201)
  await pool.query(`update mail_use set sent = 50 where kind = 'report'`)
  expect((await report({ site: slug, reason: 'scam', details: 'two' })).status).toBe(201)
  delete process.env.CONTACT_EMAIL
  expect((await report({ site: slug, reason: 'scam', details: 'three' })).status).toBe(201)
  quiet.mockRestore()
  expect(reported()).toHaveLength(1)
  const { out } = await command('reports')
  for (const part of ['one', 'two', 'three']) expect(out).toContain(part)
})

test('one visitor can report five times an hour, and one website is reported 50 times a day', async () => {
  const [one, two] = [await ownerWithSite(), await ownerWithSite()]
  const six = await Promise.all(Array.from({ length: 6 }, () => report({ site: one.slug, reason: 'scam' }, '192.0.2.7')))
  expect(six.map((r) => r.status).sort()).toEqual([201, 201, 201, 201, 201, 429])
  await pool.query(`insert into reports (workspace_id, reason) select $1, 'scam' from generate_series(1, 45)`, [one.crm])
  expect((await report({ site: one.slug, reason: 'scam' })).status).toBe(429)
  expect((await report({ site: two.slug, reason: 'scam' })).status).toBe(201)
})

test('owners never see who reported them, also not through the database', async () => {
  const { crm, slug, call } = await ownerWithSite()
  await report({ site: slug, reason: 'scam', email: 'mira@example.com' })
  expect(JSON.stringify((await call('GET', `crm/${crm}/site`)).body)).not.toContain('mira')
  await expect(insideCrm(crm, (db) => db.query('select 1 from reports'))).rejects.toThrow('permission denied')
  await expect(insideCrm(crm, (db) => db.query('update sites set offline_since = null'))).rejects.toThrow('permission denied')
})

test('a website that was taken offline is gone for visitors, and its owner cannot bring it back or move it', async () => {
  const owner = await ownerWithSite()
  const { crm, slug, call } = owner
  const { site, forms } = (await call('GET', `crm/${crm}/site`)).body
  const form = Object.keys(forms)[0]!
  const values = Object.fromEntries(forms[form].filter((f: any) => f.required).map((f: any) => [f.id, '98222 41714']))
  await report({ site: slug, reason: 'scam' })
  expect((await visit('POST', `site/${slug}/forms/${form}`, { values })).status).toBe(201)
  const leads = async () => (await call('GET', `crm/${crm}`)).body.counts
  const before = await leads()

  // The whole address works too, as it is in the email.
  expect(await command('off', `http://localhost:3000/s/${slug}`)).toMatchObject({ code: 0, out: expect.stringContaining('offline') })
  const unknown = await visit('GET', 'site/no-such-site-1234')
  expect(await visit('GET', `site/${slug}`)).toEqual(unknown)
  expect(await visit('POST', `site/${slug}/forms/${form}`, { values })).toEqual(unknown)

  const now = (await call('GET', `crm/${crm}/site`)).body
  expect(now).toMatchObject({ site, offline: true })
  expect(await leads()).toEqual(before)
  const refused = await call('PATCH', `crm/${crm}/site`, { published: true })
  expect(refused).toEqual({ status: 409, body: { message: expect.stringContaining('help@zapfront.example') } })

  // The same website at a new address: a new CRM, or a copy of this one made from a template. Also with a helper.
  const second = await withSite(owner, false)
  expect((await call('PATCH', `crm/${second.crm}/site`, { published: true })).status).toBe(409)
  const template = (await call('POST', `crm/${crm}/template`, { name: 'Again' })).body.id
  const copy = crypto.randomUUID()
  expect((await call('POST', 'crm/from-template', { id: copy, template })).status).toBe(201)
  const helper = await teammate({ call, crm: copy }, 'owner')
  for (const who of [call, helper.call]) expect((await who('PATCH', `crm/${copy}/site`, { published: true })).status).toBe(409)
  // Nobody else notices.
  await ownerWithSite()

  expect((await command('reports')).out).toContain('No open reports')
  expect(await command('on', slug)).toMatchObject({ code: 0, out: expect.stringContaining('online') })
  expect((await visit('GET', `site/${slug}`)).status).toBe(200)
  expect((await call('GET', `crm/${crm}/site`)).body).toMatchObject({ published: true, offline: false })
  expect((await call('PATCH', `crm/${copy}/site`, { published: true })).status).toBe(204)
})

test('an owner can still unpublish it meanwhile, and then it does not come back by itself', async () => {
  const { crm, slug, call } = await ownerWithSite()
  await command('off', slug)
  expect((await call('PATCH', `crm/${crm}/site`, { published: false })).status).toBe(204)
  expect((await command('on', slug)).out).toContain('not published')
  expect((await visit('GET', `site/${slug}`)).status).toBe(404)
})

test('keeping a website online closes its reports, and a typing mistake changes nothing', async () => {
  const { slug } = await ownerWithSite()
  await report({ site: slug, reason: 'scam' })
  for (const words of [['off', 'no-such-site-1234'], ['off'], ['delete', slug], []]) expect((await command(...words)).code).toBe(1)
  expect((await command('reports')).out).toContain(slug)
  expect((await command('on', slug)).code).toBe(0)
  expect((await command('reports')).out).toContain('No open reports')
  expect((await visit('GET', `site/${slug}`)).status).toBe(200)
})

test('taking one offline names what else its owner has online', async () => {
  const first = await ownerWithSite()
  const second = await withSite(first)
  const other = await ownerWithSite()
  const { out } = await command('off', first.slug)
  expect(out).toContain(second.slug)
  expect(out).not.toContain(other.slug)
})
