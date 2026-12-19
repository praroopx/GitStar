import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { z } from 'zod'
import { AiError, draftCrm } from './ai.ts'
import { auth } from './auth.ts'
import { type Blueprint, checkData, type CrmObject, type CrmRecord, Draft, toBlueprint } from './blueprint.ts'
import { pool, transaction } from './db.ts'

const DRAFTS_PER_DAY = 10
const columns = 'id, stage_id as "stageId", data'
const isId = (text: string) => z.uuid().safeParse(text).success

export const crm = new Hono<{ Variables: { userId: string } }>()

crm.use(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session) return c.json({ message: 'Please sign in again.' }, 401)
  c.set('userId', session.user.id)
  await next()
})
crm.use(bodyLimit({ maxSize: 1024 * 1024, onError: (c) => c.json({ message: 'That is too much at once.' }, 413) }))

// Every query on CRM data starts here: the workspace comes from the signed-in person, never from the request.
async function workspaceOf(userId: string) {
  const { rows } = await pool.query<{ id: string; name: string; blueprint: Blueprint }>(
    `select w.id, w.name, b.definition as blueprint
     from workspaces w join blueprints b on b.workspace_id = w.id
     where w.owner_id = $1
     order by b.version desc limit 1`,
    [userId],
  )
  return rows[0]
}

const hasStage = (object: CrmObject, stageId: unknown) =>
  object.stages.length ? object.stages.some((s) => s.id === stageId) : stageId === null

crm.get('/', async (c) => {
  const workspace = await workspaceOf(c.get('userId'))
  return c.json(workspace ? { name: workspace.name, blueprint: workspace.blueprint } : null)
})

crm.post('/draft', async (c) => {
  const body = z.object({ description: z.string().trim().min(1).max(2000) }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'Describe your business in 1 to 2,000 characters.' }, 400)

  const userId = c.get('userId')
  const request = await transaction(async (db) => {
    // Locks this person's row, so ten requests at once can't all slip under the limit.
    await db.query('select 1 from "user" where id = $1 for update', [userId])
    const { rows } = await db.query<{ id: string }>(
      `insert into ai_requests (user_id)
       select $1 where (select count(*) from ai_requests where user_id = $1 and created_at > now() - interval '24 hours') < $2
       returning id`,
      [userId, DRAFTS_PER_DAY],
    )
    return rows[0]
  })
  if (!request) return c.json({ message: `You have used your ${DRAFTS_PER_DAY} designs for today. Please try again tomorrow.` }, 429)

  try {
    return c.json(await draftCrm(body.data.description))
  } catch (error) {
    if (!(error instanceof AiError)) throw error
    if (error.reason === 'unclear') return c.json({ message: 'I could not design a CRM from that. Try adding who your customers are and what happens with them.' }, 422)
    await pool.query('delete from ai_requests where id = $1', [request.id])
    return c.json({ message: 'The AI is busy right now. Please try again in a minute.' }, 503)
  }
})

crm.post('/', async (c) => {
  const body = z.object({ draft: Draft }).safeParse(await c.req.json().catch(() => null))
  if (!body.success) return c.json({ message: 'This design cannot be saved. Please design it again.' }, 400)

  const { name, blueprint, records } = toBlueprint(body.data.draft)
  const saved = await transaction(async (db) => {
    const { rows } = await db.query<{ id: string }>(
      'insert into workspaces (owner_id, name) values ($1, $2) on conflict (owner_id) do nothing returning id',
      [c.get('userId'), name],
    )
    const workspace = rows[0]
    if (!workspace) return false
    await db.query('insert into blueprints (workspace_id, version, definition) values ($1, 1, $2)', [workspace.id, blueprint])
    await db.query(
      `insert into records (workspace_id, object_id, stage_id, data)
       select $1, (r->>'objectId')::uuid, (r->>'stageId')::uuid, r->'data' from jsonb_array_elements($2::jsonb) r`,
      [workspace.id, JSON.stringify(records)],
    )
    return true
  })
  return saved ? c.json({ name, blueprint }, 201) : c.json({ message: 'You already have a CRM.' }, 409)
})

crm.get('/records', async (c) => {
  const workspace = await workspaceOf(c.get('userId'))
  const object = workspace?.blueprint.objects.find((o) => o.id === c.req.query('object'))
  if (!workspace || !object) return c.json({ message: 'Not found.' }, 404)
  // shortcut: the newest 500 only, add paging when someone has more
  const { rows } = await pool.query<CrmRecord>(
    `select ${columns} from records where workspace_id = $1 and object_id = $2 order by created_at desc, id limit 500`,
    [workspace.id, object.id],
  )
  return c.json(rows)
})

const NewRecord = z.object({ objectId: z.string(), stageId: z.string().nullable(), data: z.unknown() })

crm.post('/records', async (c) => {
  const body = NewRecord.safeParse(await c.req.json().catch(() => null)).data
  const workspace = await workspaceOf(c.get('userId'))
  const object = workspace?.blueprint.objects.find((o) => o.id === body?.objectId)
  if (!body || !workspace || !object || !hasStage(object, body.stageId)) return c.json({ message: 'This record does not fit your CRM. Please reload the page.' }, 400)
  const checked = checkData(object, body.data)
  if ('errors' in checked) return c.json({ message: 'Please check the marked fields.', fields: checked.errors }, 400)
  const { rows } = await pool.query<CrmRecord>(
    `insert into records (workspace_id, object_id, stage_id, data) values ($1, $2, $3, $4) returning ${columns}`,
    [workspace.id, object.id, body.stageId, checked.data],
  )
  return c.json(rows[0]!, 201)
})

const Change = z.object({ stageId: z.string().nullable().optional(), data: z.unknown().optional() })

crm.patch('/records/:id', async (c) => {
  const id = c.req.param('id')
  const workspace = await workspaceOf(c.get('userId'))
  if (!workspace || !isId(id)) return c.json({ message: 'Not found.' }, 404)
  const found = await pool.query<{ object_id: string }>('select object_id from records where id = $1 and workspace_id = $2', [id, workspace.id])
  const object = workspace.blueprint.objects.find((o) => o.id === found.rows[0]?.object_id)
  if (!object) return c.json({ message: 'This record was deleted.' }, 404)

  const body = Change.safeParse(await c.req.json().catch(() => null)).data
  if (!body || (body.stageId !== undefined && !hasStage(object, body.stageId))) return c.json({ message: 'This change does not fit your CRM. Please reload the page.' }, 400)
  const checked = checkData(object, body.data ?? {}, true)
  if ('errors' in checked) return c.json({ message: 'Please check the marked fields.', fields: checked.errors }, 400)

  // Merging in the database keeps other people's changes to other fields.
  const { rows } = await pool.query<CrmRecord>(
    `update records set data = jsonb_strip_nulls(data || $3::jsonb), stage_id = coalesce($4, stage_id), updated_at = now()
     where id = $1 and workspace_id = $2 returning ${columns}`,
    [id, workspace.id, checked.data, body.stageId ?? null],
  )
  return rows[0] ? c.json(rows[0]) : c.json({ message: 'This record was deleted.' }, 404)
})

crm.delete('/records/:id', async (c) => {
  const id = c.req.param('id')
  const workspace = await workspaceOf(c.get('userId'))
  const deleted = workspace && isId(id) && (await pool.query('delete from records where id = $1 and workspace_id = $2', [id, workspace.id])).rowCount
  return deleted ? c.body(null, 204) : c.json({ message: 'This record was already deleted.' }, 404)
})
