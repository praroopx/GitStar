import { Hono } from 'hono'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import type { Teammate } from './blueprint.ts'
import { type Action, problemOf, Rule, type Run, type SavedRule } from './rule.ts'
import { inWorkspace, isId, newestBlueprint, Refused, type SignedIn } from './workspace.ts'

const RULES = 20

// Whoever knows the whole address of a Zapier or Google script can send things to it.
const withoutKey = (action: Action): Action => (action.type === 'call' ? { ...action, url: new URL(action.url).origin } : action)

// Sign-in is already checked by the routes in crm.ts, which share the same address.
export const automations = new Hono<SignedIn>()

async function about(db: PoolClient, id: string) {
  const { blueprint } = await newestBlueprint(db, id)
  const people = await db.query<Teammate>('select u.id, u.name from members m join "user" u on u.id = m.user_id where m.workspace_id = $1', [id])
  return { blueprint, people: people.rows }
}

automations.get('/:crm/automations', async (c) => {
  const id = c.req.param('crm')
  return c.json(
    await inWorkspace(c.get('userId'), id, 'viewer', async (db, role) => {
      const { blueprint, people } = await about(db, id)
      const rules = await db.query<SavedRule>(
        'select id, object_id as "objectId", trigger, action, enabled from automations where workspace_id = $1 order by created_at desc, id',
        [id],
      )
      const runs = await db.query<Run & { objectId: string; data: Record<string, unknown> | null }>(
        `select u.id, u.automation_id as "ruleId", u.record_id as "recordId", u.status, u.message, u.created_at as at, a.object_id as "objectId", r.data
         from automation_runs u join automations a on a.id = u.automation_id left join records r on r.id = u.record_id
         where u.workspace_id = $1 order by u.id desc limit 50`,
        [id],
      )
      return {
        rules: rules.rows.map((rule) => ({ ...rule, action: role === 'owner' ? rule.action : withoutKey(rule.action), problem: problemOf(rule, blueprint, people) })),
        runs: runs.rows.map(({ data, objectId, ...run }) => {
          const title = blueprint.objects.find((o) => o.id === objectId)?.fields[0]
          return { ...run, name: (title && data && String(data[title.id])) || null }
        }),
      }
    }),
  )
})

automations.post('/:crm/automations', async (c) => {
  const id = c.req.param('crm')
  const body = Rule.safeParse(await c.req.json().catch(() => null))
  // Anyone can be a guest, so anyone could make our server call any address.
  if (c.get('guest') && body.data?.action.type === 'call') throw new Refused(403, 'A demo cannot send leads to another address. Make an account, it is free, and do it there.')
  return inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    const { blueprint, people } = await about(db, id)
    const problem = body.success ? problemOf(body.data, blueprint, people) : body.error.issues[0]?.path.includes('days') ? 'Enter a whole number of days, from 1 to 365.' : 'Please fill in the whole rule.'
    if (problem || !body.success) return c.json({ message: problem }, 400)
    const { objectId, trigger, action } = body.data
    const { rows: had } = await db.query<{ all: number; same: number }>(
      `select count(*)::int as all, count(*) filter (where object_id = $2 and trigger = $3 and action = $4)::int as same from automations where workspace_id = $1`,
      [id, objectId, trigger, action],
    )
    // Such as with a double click
    if (had[0]!.same) return c.json({ message: 'This rule is already there.' }, 409)
    if (had[0]!.all >= RULES) return c.json({ message: `A CRM can have ${RULES} rules. Delete one first.` }, 409)
    const { rows } = await db.query<{ id: string }>('insert into automations (workspace_id, object_id, trigger, action) values ($1, $2, $3, $4) returning id', [id, objectId, trigger, action])
    return c.json(rows[0]!, 201)
  })
})

const gone = () => new Refused(404, 'This rule was already deleted.')

automations.patch('/:crm/automations/:rule', async (c) => {
  const { crm: id, rule } = c.req.param()
  const body = z.strictObject({ enabled: z.boolean() }).safeParse(await c.req.json().catch(() => null))
  return inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    if (!body.success) return c.json({ message: 'Choose on or off.' }, 400)
    // Switched on again, it starts from now.
    const changed = isId(rule) && (await db.query('update automations set enabled = $3, since = now() where id = $1 and workspace_id = $2 and enabled <> $3', [rule, id, body.data.enabled])).rowCount
    if (!changed && !(isId(rule) && (await db.query('select 1 from automations where id = $1 and workspace_id = $2', [rule, id])).rowCount)) throw gone()
    return c.body(null, 204)
  })
})

automations.delete('/:crm/automations/:rule', async (c) => {
  const { crm: id, rule } = c.req.param()
  await inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    if (!(isId(rule) && (await db.query('delete from automations where id = $1 and workspace_id = $2', [rule, id])).rowCount)) throw gone()
  })
  return c.body(null, 204)
})
