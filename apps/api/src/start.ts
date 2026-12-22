// Ways to start without describing a business: from a template.
import { Hono } from 'hono'
import { z } from 'zod'
import { type Blueprint, type Draft, name, toBlueprint } from './blueprint.ts'
import { createCrm, type NewCrm } from './crm.ts'
import { pool, transaction } from './db.ts'
import { type Site, toSite } from './site.ts'
import { findSite } from './sites.ts'
import { type Template, templates } from './templates.ts'
import { inWorkspace, isId, newestBlueprint, Refused, type SignedIn, signedIn } from './workspace.ts'

const TEMPLATES = 20 // of your own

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

// "+2" in a date field is the day after tomorrow.
function withDates(draft: Draft): Draft {
  const day = (days: string) => new Date(Date.now() + Number(days) * 86_400_000).toISOString().slice(0, 10)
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
