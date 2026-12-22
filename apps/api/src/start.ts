// Ways to start without describing a business: from a template, or as a guest in a demo.
import { Hono } from 'hono'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { auth, GUESTS, isGuest } from './auth.ts'
import { type Blueprint, type Draft, name, toBlueprint } from './blueprint.ts'
import { createCrm, type NewCrm } from './crm.ts'
import { env, pool, transaction } from './db.ts'
import type { Rule } from './rule.ts'
import { type Site, toSite } from './site.ts'
import { findSite } from './sites.ts'
import { type Template, templates } from './templates.ts'
import { perAddress, tooBig } from './visitors.ts'
import { inWorkspace, isId, newestBlueprint, Refused, type SignedIn, signedIn } from './workspace.ts'

const TEMPLATES = 20 // of your own
const DEMOS_A_DAY = 300
const HOUR = 60 * 60_000
const visitorMayTry = perAddress(5, HOUR)

// Sign-in for what is under /crm is already checked by the routes in crm.ts, which share the same address.
export const start = new Hono<SignedIn>()

type Saved = { id: string; name: string; blueprint: Blueprint; site: Site | null }
type Outline = { objects: { plural: string; stages: { name: string }[] }[]; sections: { heading: string; form: object | null }[] }

const outline = ({ objects, sections }: Outline) => ({
  kinds: objects.map(({ plural, stages }) => ({ plural, stages: stages.map((s) => s.name) })),
  forms: sections.flatMap(({ heading, form }) => (form ? [heading] : [])),
})

start.get('/templates', (c) =>
  c.json(
    templates.map(({ id, name, about, draft, site }) => ({
      id,
      name,
      about,
      ...outline({ objects: draft.objects.map(({ plural, stages }) => ({ plural, stages: stages.map((name) => ({ name })) })), sections: site.sections }),
    })),
  ),
)

const saved = 'select id, name, definition as blueprint, site from templates where user_id = $1'

start.get('/my-templates', signedIn, async (c) => {
  const { rows } = await pool.query<Saved>(`${saved} order by created_at desc, id`, [c.get('userId')])
  return c.json(rows.map(({ id, name, blueprint, site }) => ({ id, name, about: site?.sections.find((s) => s.kind === 'hero')?.text ?? '', ...outline({ objects: blueprint.objects, sections: site?.sections ?? [] }) })))
})

const notFound = () => new Refused(404, 'This template was not found.')

start.delete('/my-templates/:id', signedIn, async (c) => {
  const id = c.req.param('id')
  if (!(isId(id) && (await pool.query('delete from templates where id = $1 and user_id = $2', [id, c.get('userId')])).rowCount)) throw notFound()
  return c.body(null, 204)
})

start.post('/crm/:crm/template', async (c) => {
  const id = c.req.param('crm')
  const userId = c.get('userId')
  const body = z.object({ name }).safeParse(await c.req.json().catch(() => null))
  const { blueprint, site } = await inWorkspace(userId, id, 'owner', async (db) => ({ ...(await newestBlueprint(db, id)), site: (await findSite(db, 'workspace_id = $1', id))?.site }))
  if (!body.success) return c.json({ message: 'Enter a name of 1 to 60 characters.' }, 400)
  return transaction(async (db) => {
    // One at a time for each person, so ten at once can't all be the last one.
    await db.query('select 1 from "user" where id = $1 for update', [userId])
    const { rows } = await db.query<{ id: string }>(
      `insert into templates (user_id, name, definition, site) select $1, $2, $3, $4 where (select count(*) from templates where user_id = $1) < $5 returning id`,
      [userId, body.data.name, blueprint, site ?? null, TEMPLATES],
    )
    return rows[0] ? c.json(rows[0], 201) : c.json({ message: `You can keep ${TEMPLATES} templates. Delete one first.` }, 409)
  })
})

start.post('/crm/from-template', async (c) => {
  const body = z.object({ id: z.uuid(), template: z.string() }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'Choose a template.' }, 400)
  const { id, template } = body.data
  const userId = c.get('userId')
  const ready = templates.find((t) => t.id === template)
  const { from, ...crm } = ready ? fromReady(ready) : await fromOwn(userId, template)
  const isNew = await transaction((db) => createCrm(db, userId, { id, ...crm, from: `Made from the template "${from}".` }))
  return c.json({ id }, isNew ? 201 : 200)
})

function fromReady({ name: from, draft, site }: Template): NewCrm & { from: string } {
  const crm = toBlueprint(withDates(draft))
  return { ...crm, site: toSite(site, crm.blueprint), from }
}

async function fromOwn(userId: string, id: string): Promise<NewCrm & { from: string }> {
  const { rows } = isId(id) ? await pool.query<Saved>(`${saved} and id = $2`, [userId, id]) : { rows: [] }
  if (!rows[0]) throw notFound()
  const { name, blueprint, site } = rows[0]
  return { name, records: [], ...withNewIds(blueprint, site), from: name }
}

// "+2" in a date field is the day after tomorrow, in India.
function withDates(draft: Draft): Draft {
  const day = (days: string) => new Date(Date.now() + (Number(days) * 24 + 5.5) * HOUR).toISOString().slice(0, 10)
  return {
    ...draft,
    objects: draft.objects.map((object) => {
      const dates = new Set(object.fields.filter((f) => f.type === 'date').map((f) => f.name))
      const fill = (v: { field: string; value: string }) => (v.value && dates.has(v.field) ? { ...v, value: day(v.value) } : v)
      return { ...object, samples: object.samples.map((sample) => ({ ...sample, values: sample.values.map(fill) })) }
    }),
  }
}

// A copy that shares no id with the first one, so the two can never mix up their data.
function withNewIds({ objects }: Blueprint, site: Site | null): { blueprint: Blueprint; site?: Site } {
  const ids = new Map<string, string>()
  const fresh = (id: string) => ids.get(id) ?? ids.set(id, crypto.randomUUID()).get(id)!
  const renew = <T extends { id: string }>(all: T[]) => all.map((one) => ({ ...one, id: fresh(one.id) }))
  const sections = site?.sections.map(({ form, ...section }) => ({
    ...section,
    form: form && { ...form, id: fresh(form.id), objectId: fresh(form.objectId), stageId: form.stageId && fresh(form.stageId), fieldIds: form.fieldIds.map(fresh) },
  }))
  return {
    blueprint: { objects: renew(objects).map((o) => ({ ...o, fields: renew(o.fields), stages: renew(o.stages) })) },
    site: site && sections ? { ...site, sections } : undefined,
  }
}

start.post('/demo', tooBig, async (c) => {
  // Another website must not be able to swap someone's sign-in for a guest's.
  const origin = c.req.header('origin')
  if (origin && origin !== new URL(env('BETTER_AUTH_URL')).origin) throw new Refused(403, 'This does not work from another website.')
  const body = z.object({ template: z.string() }).safeParse(await c.req.json().catch(() => null))
  const template = templates.find((t) => t.id === body.data?.template)
  if (!template) throw notFound()
  const user = (await auth.api.getSession({ headers: c.req.raw.headers }))?.user
  // It would sign them out, and their own CRMs would seem to be gone.
  if (user && !isGuest(user.email)) throw new Refused(409, 'You are signed in, so make a new CRM from a ready one instead.')
  if (!visitorMayTry(c)) return c.json({ message: 'You opened many demos. Please try again in an hour.' }, 429)
  if (!(await demoIsLeft())) return c.json({ message: 'There were too many demos today. Please try again tomorrow, or make an account. It is free.' }, 429)

  // Someone who opens a second demo stays the same guest, or the first one, in another tab, would stop working.
  // Not when they are an old guest, because the new demo would be deleted with them.
  const isRecent = user && user.createdAt.getTime() > Date.now() - 12 * HOUR
  const guest = isRecent ? { id: user.id, cookies: [] } : await newGuest(c.req.raw.headers)
  const id = crypto.randomUUID()
  await transaction((db) => createDemo(db, guest.id, id, template))
  for (const cookie of guest.cookies) c.header('set-cookie', cookie, { append: true })
  return c.json({ id }, 201)
})

const demoIsLeft = () =>
  transaction(async (db) => {
    // One at a time, so ten at once can't all be the last one.
    await db.query('lock table demos in share row exclusive mode')
    const { rowCount } = await db.query(`insert into demos select from demos where created_at > now() - interval '24 hours' having count(*) < $1`, [DEMOS_A_DAY])
    return rowCount === 1
  })

async function newGuest(headers: Headers): Promise<{ id: string; cookies: string[] }> {
  // Nobody knows the password, so when the sign-in ends, nobody can get back in.
  const account = { name: 'Guest', email: `guest-${crypto.randomUUID()}${GUESTS}`, password: crypto.randomUUID() }
  await auth.api.signUpEmail({ body: account })
  const signedIn = await auth.api.signInEmail({ body: account, headers, returnHeaders: true })
  return { id: signedIn.response.user.id, cookies: signedIn.headers.getSetCookie() }
}

// The template's CRM, as if it has been in use for some weeks: its rules are there, and gave some of the leads to the guest.
async function createDemo(db: PoolClient, guest: string, id: string, template: Template) {
  const { from, ...crm } = fromReady(template)
  const { objects } = crm.blueprint
  const records = crm.records.map((record, i) => {
    const { stages } = objects.find((o) => o.id === record.objectId)!
    // The further a lead is, the longer ago somebody changed it.
    const hours = 1 + stages.findIndex((s) => s.id === record.stageId) * 4 * 24 + (i % 10) * 5
    return { ...record, id: crypto.randomUUID(), at: new Date(Date.now() - hours * HOUR) }
  })
  const rules = template.rules.map(({ list, type, stage, days = 0 }) => {
    const object = objects.find((o) => o.name === list)!
    const fieldId = object.fields.find((f) => f.type === 'person')!.id
    const stageId = (object.stages.find((s) => s.name === stage) ?? object.stages[0]!).id
    const trigger = type === 'created' ? { type } : type === 'moved' ? { type, stageId } : { type, days, stageId }
    const rule: Rule = { objectId: object.id, trigger, action: { type: 'assign', fieldId, userId: guest } }
    const did = records.filter((r) => r.stageId === stageId)
    for (const { data } of did) data[fieldId] = guest
    return { id: crypto.randomUUID(), rule, did: did.map((r) => ({ record: r.id, at: new Date(r.at.getTime() + days * 24 * HOUR + 1000) })) }
  })
  await createCrm(db, guest, { ...crm, id, records, from: `Made from the template "${from}".` })
  // Its text is ours. A guest can't publish anything, see sites.ts.
  await db.query('update sites set published = true where workspace_id = $1', [id])
  for (const [i, { id: automation, rule }] of rules.entries()) {
    // On only from this moment, which is after the leads were saved, or the worker would give away all of them.
    await db.query(
      `insert into automations (id, workspace_id, object_id, trigger, action, since, created_at)
       values ($1, $2, $3, $4, $5, clock_timestamp(), now() - (60 + $6::int) * interval '1 day')`,
      [automation, id, rule.objectId, rule.trigger, rule.action, i],
    )
  }
  const runs = rules.flatMap((r) => r.did.map((run) => ({ ...run, automation: r.id })))
  await db.query(
    `insert into automation_runs (workspace_id, automation_id, record_id, key, status, message, created_at)
     select $1, automation, record, 'demo', 'done', 'Given to Guest', at from jsonb_to_recordset($2) as r(automation uuid, record uuid, at timestamptz) order by at`,
    [id, JSON.stringify(runs)],
  )
}

// Deletes guests after a day, and their CRMs, except one that someone else also owns. Everything in a CRM goes with it.
export const forgetGuests = () =>
  transaction(async (db) => {
    const old = `select id from "user" where email like '%${GUESTS}' and "createdAt" < now() - interval '24 hours'`
    const theirs = `id in (select workspace_id from members where role = 'owner' and user_id in (${old}))`
    // Locked before looking who owns it, because someone may be made an owner right now (see inLockedTeam).
    await db.query(`select 1 from workspaces where ${theirs} order by id for update`)
    await db.query(`delete from workspaces w where ${theirs} and not exists (select 1 from members where workspace_id = w.id and role = 'owner' and user_id not in (${old}))`)
    await db.query(`delete from "user" where id in (${old})`)
    await db.query(`delete from demos where created_at < now() - interval '24 hours'`)
    await db.query(`delete from ai_requests where user_id is null and created_at < now() - interval '24 hours'`)
  })
