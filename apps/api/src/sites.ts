import { randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { type Blueprint, checkData, type CrmObject, type Field } from './blueprint.ts'
import { logoOf } from './brand.ts'
import { pool } from './db.ts'
import type { Site, SiteForm } from './site.ts'
import { perAddress, tooBig } from './visitors.ts'
import { asVisitor, inWorkspace, newestBlueprint, Refused, type SignedIn } from './workspace.ts'

const FORMS_PER_DAY = 200
const visitorMaySend = perAddress(10, 10 * 60_000)

// `offline`: we took it offline, see scripts/website.ts.
type Found = { crm: string; slug: string; published: boolean; offline: boolean; logo: string | null; site: Site; blueprint: Blueprint }
type FormField = Field & { required: boolean }

// Without the forms for a list that was removed.
export async function findSite(db: Pick<PoolClient, 'query'>, where: string, value: string): Promise<Found | undefined> {
  const { rows } = await db.query<Omit<Found, 'blueprint'>>(`select workspace_id as crm, slug, published, offline_since is not null as offline, ${logoOf('sites.workspace_id')}, definition as site from sites where ${where}`, [value])
  if (!rows[0]) return undefined
  const { site, ...found } = rows[0]
  const { blueprint } = await newestBlueprint(db, found.crm)
  const sections = site.sections.filter(({ form }) => !form || blueprint.objects.some((o) => o.id === form.objectId))
  return { ...found, site: { ...site, sections }, blueprint }
}

// The random end keeps two websites with one title apart, and nobody can find websites by trying names.
function slugFor(title: string) {
  const plain = title.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return `${plain.slice(0, 40).replace(/^-|-$/g, '') || 'site'}-${randomBytes(5).toString('hex')}`
}

export const saveSite = (db: PoolClient, crm: string, site: Site) =>
  db.query('insert into sites (workspace_id, slug, definition) values ($1, $2, $3)', [crm, slugFor(site.title), site])

const isContact = ({ type }: Field) => type === 'phone' || type === 'email'
const objectOf = (form: SiteForm, { objects }: Blueprint): CrmObject => objects.find((o) => o.id === form.objectId)!

function fieldsOf(form: SiteForm, blueprint: Blueprint): FormField[] {
  const { fields } = objectOf(form, blueprint)
  // A record can't be saved without its first field, so every form asks for that one, and asks it first.
  const ids = new Set([fields[0]!.id, ...form.fieldIds])
  const asked = [...ids].flatMap((id) => fields.find((f) => f.id === id && f.type !== 'person') ?? [])
  const onlyOneContact = asked.filter(isContact).length === 1
  return asked.map((field, i) => {
    const { id, name, type, options } = field
    return { id, name, type, options, required: i === 0 || (onlyOneContact && isContact(field)) }
  })
}

const formsOf = ({ site, blueprint }: Found) =>
  Object.fromEntries(site.sections.flatMap(({ form }) => (form ? [[form.id, fieldsOf(form, blueprint)]] : [])))

// Sign-in is already checked by the routes in crm.ts, which share the same address.
export const ownSite = new Hono<SignedIn>()

const noSite = () => new Refused(404, 'This CRM has no website.')

const stopped = () => {
  const { CONTACT_EMAIL } = process.env
  return new Refused(409, `We took a website of this CRM’s owner offline, so no website can be published here now.${CONTACT_EMAIL ? ` Write to ${CONTACT_EMAIL} about it.` : ''}`)
}

ownSite.get('/:crm/site', async (c) => {
  const id = c.req.param('crm')
  const found = await inWorkspace(c.get('userId'), id, 'viewer', (db) => findSite(db, 'workspace_id = $1', id))
  if (!found) throw noSite()
  const { site, slug, published, offline, logo } = found
  return c.json({ site, slug, published, offline, logo, forms: formsOf(found) })
})

ownSite.patch('/:crm/site', async (c) => {
  const id = c.req.param('crm')
  const body = z.strictObject({ published: z.boolean() }).safeParse(await c.req.json().catch(() => null))
  return inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    if (!body.success) return c.json({ message: 'Choose if the website is published or not.' }, 400)
    // Nobody knows who a guest is, and they can bring their own text. The website of the demo itself is public from the start.
    if (body.data.published && c.get('guest')) throw new Refused(403, 'A demo cannot publish a website. Make an account, it is free, and do it there.')
    const changed = await db.query('update sites set published = $2, updated_at = now() where workspace_id = $1 and not ($2 and owner_is_offline())', [id, body.data.published])
    if (!changed.rowCount) throw (await findSite(db, 'workspace_id = $1', id)) ? stopped() : noSite()
    return c.body(null, 204)
  })
})

// For visitors, who have no account.
export const publicSite = new Hono()

const notFound = () => new Refused(404, 'This website was not found.')

// Also says no to one that is not published or that we took offline, in the same words, so nobody learns which addresses exist.
export async function findPublished(slug: string): Promise<Found> {
  // Postgres refuses some characters, and a slug has none of them.
  if (!/^[a-z0-9-]+$/.test(slug)) throw notFound()
  return (await findSite(pool, 'slug = $1 and published and offline_since is null', slug)) ?? Promise.reject(notFound())
}

publicSite.get('/:slug', async (c) => {
  const found = await findPublished(c.req.param('slug'))
  // Which record type and stage a form uses is nobody's business. The questions are in `forms`.
  const sections = found.site.sections.map((section) => ({ ...section, form: section.form && { id: section.form.id, button: section.form.button } }))
  return c.json({ site: { ...found.site, sections }, logo: found.logo, forms: formsOf(found) })
})

publicSite.post('/:slug/forms/:form', tooBig, async (c) => {
  const { crm, site, blueprint } = await findPublished(c.req.param('slug'))
  const form = site.sections.find((s) => s.form?.id === c.req.param('form'))?.form
  if (!form) throw notFound()
  const body = z.object({ values: z.unknown(), website: z.unknown() }).partial().safeParse(await c.req.json().catch(() => null)).data
  // People can't see this field. Programs that fill it in get the usual answer, so they learn nothing.
  if (body?.website) return c.body(null, 201)

  const object = objectOf(form, blueprint)
  const fields = fieldsOf(form, blueprint)
  const values = body?.values as Record<string, unknown> | undefined
  // Someone had the page open while an owner removed a field. Their lead counts, without that answer.
  if (values) for (const id of form.fieldIds) if (!fields.some((f) => f.id === id)) delete values[id]
  const checked = checkData({ ...object, fields }, values, [])
  const errors = 'errors' in checked ? checked.errors : {}
  const contacts = fields.filter(isContact)
  if (contacts.length && contacts.every(({ id }) => isEmpty(values?.[id]))) {
    const ways = contacts.map(({ type }) => (type === 'phone' ? 'a phone number' : 'an email address'))
    for (const { id } of contacts) errors[id] = `Enter ${[...new Set(ways)].join(' or ')}`
  }
  if ('errors' in checked || Object.keys(errors).length) return c.json({ message: 'Please check the marked fields.', fields: errors }, 400)

  if (!visitorMaySend(c)) return c.json({ message: 'Too many forms were sent from here. Please try again in 10 minutes.' }, 429)
  if (!(await siteMayTake(crm))) return c.json({ message: 'This website has received too many forms today. Please try again tomorrow.' }, 429)
  await asVisitor(crm, async (db, { objects }) => {
    // Looked up again, because the CRM may have been changed a moment ago.
    const now = objects.find((o) => o.id === object.id)
    if (!now) throw notFound()
    await db.query('insert into records (workspace_id, object_id, stage_id, data) values ($1, $2, $3, $4)', [crm, now.id, now.stages[0]?.id ?? null, checked.data])
  })
  return c.body(null, 201)
})

// The same idea of empty as checkData. Values that are not text already have an error of their own.
const isEmpty = (value: unknown) => value === undefined || value === null || (typeof value === 'string' && !value.replaceAll('\0', '').trim())

// Counted in one step in the database, so it holds for forms sent at the same moment and after a restart.
async function siteMayTake(crm: string) {
  const { rowCount } = await pool.query(
    `update sites set
       sent = case when sent_since > now() - interval '24 hours' then sent + 1 else 1 end,
       sent_since = case when sent_since > now() - interval '24 hours' then sent_since else now() end
     where workspace_id = $1 and (sent < $2 or sent_since <= now() - interval '24 hours')`,
    [crm, FORMS_PER_DAY],
  )
  return rowCount === 1
}
