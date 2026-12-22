import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { AiError, draftCrm } from './ai.ts'
import { isGuest } from './auth.ts'
import { type Blueprint, checkData, type CrmObject, type CrmRecord, Draft, type NewRecord, type Teammate, toBlueprint, visibleLead } from './blueprint.ts'
import { logoOf } from './brand.ts'
import { pool, transaction } from './db.ts'
import { DraftSite, type Site, toSite } from './site.ts'
import { saveSite } from './sites.ts'
import { inWorkspace, isId, newestBlueprint, Refused, type SignedIn, signedIn } from './workspace.ts'

const PER_DAY = { design: 10, change: 30 }
type Turn = keyof typeof PER_DAY
// Someone who tries a demo has fewer, for both together. All guests also share a limit, because anyone can become a new one.
const GUEST_HAS = 3
const GUESTS_SHARE = 40
// Everyone together. Accounts are free, so the limits above don't stop someone who makes many of them.
const ALL_SHARE = 400
const GUEST_CRMS = 5
const GUEST_LEADS = 500 // in one CRM
const columns = 'id, stage_id as "stageId", data'

export const crm = new Hono<SignedIn>()

crm.use(signedIn)
crm.use(bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ message: 'That is too much at once.' }, 413) }))

// Uses up one of today's questions to the AI. If there is none left, `none` says so. Designs and typed changes are counted apart.
// Everything that asks an AI takes a turn first. What one turn can cost: a design or a typed change is one question. A build is at most
// 9 (the CRM, the website, the wishes and 6 fixes) and 7 comparisons by the decision model, and asks nothing after 8 minutes (see build.ts).
// An answer that is not usable is asked for again: once, or 3 times in a build, and once more from the start if the backup AI takes over.
export async function takeTurn(db: PoolClient, userId: string, kind: Turn): Promise<{ id: string } | { none: string }> {
  // Locks this person's row, so ten requests at once can't all slip under the limit.
  const person = await db.query<{ email: string }>('select email from "user" where id = $1 for update', [userId])
  const guest = isGuest(person.rows[0]!.email)
  // Until the end of this transaction, for the same reason: people share limits too.
  await db.query(`select pg_advisory_xact_lock(hashtext('asking the AI'))`)
  const { rows } = await db.query<{ all: number; guests: number; mine: number }>(
    `select count(*)::int as all, count(*) filter (where guest)::int as guests, count(*) filter (where user_id = $1 and (guest or kind = $2))::int as mine
     from ai_requests where created_at > now() - interval '24 hours'`,
    [userId, kind],
  )
  const used = rows[0]!
  if (used.all >= ALL_SHARE) return { none: 'The AI has answered as many questions as it can today, for everyone together. It is nothing you did. Please try again tomorrow. Everything else still works.' }
  if (guest && (used.mine >= GUEST_HAS || used.guests >= GUESTS_SHARE)) return { none: 'This demo has no questions to the AI left for today. Make an account, it is free, and go on there.' }
  if (!guest && used.mine >= PER_DAY[kind]) return { none: `You have used your ${PER_DAY[kind]} ${kind}s for today. Please try again tomorrow.` }
  const turn = await db.query<{ id: string }>('insert into ai_requests (user_id, kind, guest) values ($1, $2, $3) returning id', [userId, kind, guest])
  return turn.rows[0]!
}

export const giveTurnBack = (id: string, db: Pick<PoolClient, 'query'> = pool) => db.query('delete from ai_requests where id = $1', [id])

async function details(db: PoolClient, id: string) {
  const crm = await db.query<{ name: string; logo: string | null }>(`select name, ${logoOf('workspaces.id')} from workspaces where id = $1`, [id])
  const { version, blueprint } = await newestBlueprint(db, id)
  const people = await db.query<Teammate>('select u.id, u.name from members m join "user" u on u.id = m.user_id where m.workspace_id = $1 order by u.name', [id])
  return { ...crm.rows[0]!, version, blueprint, people: people.rows }
}

export type NewCrm = { name: string; blueprint: Blueprint; records: NewRecord[]; site?: Site }

// Returns if it is new. With the same id again, such as after a double click, it stays one CRM.
// `from` is the first line of its history.
export async function createCrm(db: PoolClient, userId: string, { id, name, blueprint, records, site, from }: NewCrm & { id: string; from: string }): Promise<boolean> {
  const { rowCount } = await db.query('insert into workspaces (id, name) values ($1, $2) on conflict (id) do nothing', [id, name])
  if (!rowCount) {
    const mine = await db.query('select 1 from members where workspace_id = $1 and user_id = $2', [id, userId])
    if (!mine.rowCount) throw new Refused(409, 'This design cannot be saved. Please design it again.')
    return false
  }
  // Locked, so ten at once can't all be the last one.
  const person = await db.query<{ email: string }>('select email from "user" where id = $1 for update', [userId])
  if (isGuest(person.rows[0]!.email)) {
    const { rowCount: has } = await db.query('select 1 from members where user_id = $1', [userId])
    if (has! >= GUEST_CRMS) throw new Refused(409, `A demo has room for ${GUEST_CRMS} CRMs. Make an account, it is free, and go on there.`)
  }
  await db.query(`insert into members (workspace_id, user_id, role) values ($1, $2, 'owner')`, [id, userId])
  await db.query('insert into blueprints (workspace_id, version, definition, user_id, lines) values ($1, 1, $2, $3, $4)', [id, blueprint, userId, JSON.stringify([from])])
  await db.query(
    `insert into records (id, workspace_id, object_id, stage_id, data, created_at, updated_at)
     select coalesce(id, gen_random_uuid()), $1, "objectId", "stageId", data, coalesce(at, now()), coalesce(at, now())
     from jsonb_to_recordset($2) as r(id uuid, "objectId" uuid, "stageId" uuid, data jsonb, at timestamptz)`,
    [id, JSON.stringify(records)],
  )
  if (site) await saveSite(db, id, site)
  return true
}

const hasStage = (object: CrmObject, stageId: unknown) =>
  object.stages.length ? object.stages.some((s) => s.id === stageId) : stageId === null

// Newest first, so a CRM you just made or joined is the one that opens.
crm.get('/', async (c) => {
  const { rows } = await pool.query(
    `select w.id, w.name, ${logoOf('w.id')}, m.role from members m join workspaces w on w.id = m.workspace_id where m.user_id = $1 order by m.created_at desc, w.id`,
    [c.get('userId')],
  )
  return c.json(rows)
})

crm.post('/draft', async (c) => {
  const body = z.object({ description: z.string().trim().min(1).max(2000) }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'Describe your business in 1 to 2,000 characters.' }, 400)

  const userId = c.get('userId')
  const design = await transaction((db) => takeTurn(db, userId, 'design'))
  if ('none' in design) return c.json({ message: design.none }, 429)

  try {
    // The id makes saving this design twice, such as with a double click, one CRM.
    return c.json({ id: crypto.randomUUID(), draft: await draftCrm(body.data.description) })
  } catch (error) {
    if (!(error instanceof AiError)) throw error
    if (error.reason === 'unclear') return c.json({ message: 'I could not design a CRM from that. Try adding who your customers are and what happens with them.' }, 422)
    await giveTurnBack(design.id)
    return c.json({ message: 'The AI is busy right now. Please try again in a minute.' }, 503)
  }
})

crm.post('/', async (c) => {
  const body = z.object({ id: z.uuid(), draft: Draft, site: DraftSite.optional() }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'This design cannot be saved. Please design it again.' }, 400)

  const { id } = body.data
  const userId = c.get('userId')
  const { name, blueprint, records } = toBlueprint(body.data.draft)
  let site: Site | undefined
  try {
    site = body.data.site && toSite(body.data.site, blueprint)
  } catch (error) {
    return c.json({ message: `${(error as Error).message}, so this website cannot be saved. Please build it again.` }, 400)
  }
  const isNew = await transaction((db) => createCrm(db, userId, { id, name, blueprint, records, site, from: 'Made from your description.' }))
  return c.json({ id }, isNew ? 201 : 200)
})

crm.get('/:crm', async (c) => {
  const id = c.req.param('crm')
  return c.json(
    await inWorkspace(c.get('userId'), id, 'viewer', async (db, role) => {
      const { rows } = await db.query<{ id: string; leads: number }>('select object_id as id, count(*)::int as leads from records where workspace_id = $1 group by 1', [id])
      const about = await details(db, id)
      return { ...about, role, counts: Object.fromEntries(rows.filter(({ id }) => about.blueprint.objects.some((o) => o.id === id)).map(({ id, leads }) => [id, leads])) }
    }),
  )
})

crm.get('/:crm/records', async (c) => {
  const id = c.req.param('crm')
  const rows = await inWorkspace(c.get('userId'), id, 'viewer', async (db) => {
    const { blueprint } = await details(db, id)
    const object = blueprint.objects.find((o) => o.id === c.req.query('object'))
    if (!object) throw new Refused(404, 'Not found.')
    // shortcut: the newest 500 only, add paging when someone has more
    const { rows } = await db.query<CrmRecord>(
      `select ${columns} from records where workspace_id = $1 and object_id = $2 order by created_at desc, id limit 500`,
      [id, object.id],
    )
    return rows.map((lead) => visibleLead(object, lead))
  })
  return c.json(rows)
})

const Lead = z.object({ objectId: z.string(), stageId: z.string().nullable(), data: z.unknown() })

crm.post('/:crm/records', async (c) => {
  const id = c.req.param('crm')
  const body = Lead.safeParse(await c.req.json().catch(() => null)).data
  return inWorkspace(c.get('userId'), id, 'member', async (db) => {
    const { blueprint, people } = await details(db, id)
    const object = blueprint.objects.find((o) => o.id === body?.objectId)
    if (!body || !object || !hasStage(object, body.stageId)) return c.json({ message: 'This record does not fit your CRM. Please reload the page.' }, 400)
    if (c.get('guest') && (await db.query('select 1 from records where workspace_id = $1 limit $2', [id, GUEST_LEADS])).rowCount === GUEST_LEADS) {
      throw new Refused(409, `A demo has room for ${GUEST_LEADS} leads. Make an account, it is free, and go on there.`)
    }
    const checked = checkData(object, body.data, people.map((p) => p.id))
    if ('errors' in checked) return c.json({ message: 'Please check the marked fields.', fields: checked.errors }, 400)
    const { rows } = await db.query<CrmRecord>(
      `insert into records (workspace_id, object_id, stage_id, data) values ($1, $2, $3, $4) returning ${columns}`,
      [id, object.id, body.stageId, checked.data],
    )
    return c.json(rows[0]!, 201)
  }, 'share')
})

const Change = z.object({ stageId: z.string().nullable().optional(), data: z.unknown().optional() })

crm.patch('/:crm/records/:record', async (c) => {
  const { crm: id, record } = c.req.param()
  const body = Change.safeParse(await c.req.json().catch(() => null)).data
  return inWorkspace(c.get('userId'), id, 'member', async (db) => {
    const gone = new Refused(404, 'This record was deleted.')
    if (!isId(record)) throw gone
    const { blueprint, people } = await details(db, id)
    const found = await db.query<{ object_id: string }>('select object_id from records where id = $1 and workspace_id = $2', [record, id])
    const object = blueprint.objects.find((o) => o.id === found.rows[0]?.object_id)
    if (!object) throw gone

    if (!body || (body.stageId !== undefined && !hasStage(object, body.stageId))) return c.json({ message: 'This change does not fit your CRM. Please reload the page.' }, 400)
    const checked = checkData(object, body.data ?? {}, people.map((p) => p.id), true)
    if ('errors' in checked) return c.json({ message: 'Please check the marked fields.', fields: checked.errors }, 400)

    // Merging in the database keeps other people's changes to other fields.
    const { rows } = await db.query<CrmRecord>(
      `update records set data = jsonb_strip_nulls(data || $3::jsonb), stage_id = coalesce($4, stage_id), stage_before = null, updated_at = now()
       where id = $1 and workspace_id = $2 returning ${columns}`,
      [record, id, checked.data, body.stageId ?? null],
    )
    if (!rows[0]) throw gone
    return c.json(visibleLead(object, rows[0]))
  }, 'share')
})

crm.delete('/:crm/records/:record', async (c) => {
  const { crm: id, record } = c.req.param()
  await inWorkspace(c.get('userId'), id, 'member', async (db) => {
    const deleted = isId(record) && (await db.query('delete from records where id = $1 and workspace_id = $2', [record, id])).rowCount
    if (!deleted) throw new Refused(404, 'This record was already deleted.')
  })
  return c.body(null, 204)
})
