import { createHash, randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import type { Role } from './blueprint.ts'
import { logoOf } from './brand.ts'
import { pool, transaction } from './db.ts'
import { inLockedTeam, inWorkspace, isId, Refused, type SignedIn, signedIn } from './workspace.ts'

export type TeamMember = { id: string; name: string; email: string; role: Role }
export type Invite = { id: string; role: Role; expiresAt: string }

const fingerprint = (token: string) => createHash('sha256').update(token).digest('hex')

// Sign-in is already checked by the routes in crm.ts, which share the same address.
export const team = new Hono<SignedIn>()

team.get('/:crm/team', async (c) => {
  const id = c.req.param('crm')
  return c.json(
    await inWorkspace(c.get('userId'), id, 'viewer', async (db, role) => {
      const members = await db.query<TeamMember>(
        `select u.id, u.name, u.email, m.role from members m join "user" u on u.id = m.user_id where m.workspace_id = $1 order by m.created_at, u.id`,
        [id],
      )
      const invites = await db.query<Invite>(
        `select id, role, expires_at as "expiresAt" from invites where workspace_id = $1 and expires_at > now() order by expires_at desc, id`,
        [id],
      )
      return { role, members: members.rows, invites: role === 'owner' ? invites.rows : [] }
    }),
  )
})

team.post('/:crm/invites', async (c) => {
  const id = c.req.param('crm')
  const userId = c.get('userId')
  const body = z.object({ role: z.enum(['member', 'viewer']) }).safeParse(await c.req.json().catch(() => null))
  return inLockedTeam(userId, id, 'owner', async (db) => {
    if (!body.success) return c.json({ message: 'Choose member or viewer.' }, 400)
    const token = randomBytes(24).toString('base64url')
    const { rows } = await db.query<Invite>(
      'insert into invites (workspace_id, role, token_hash, created_by) values ($1, $2, $3, $4) returning id, role, expires_at as "expiresAt"',
      [id, body.data.role, fingerprint(token), userId],
    )
    return c.json({ ...rows[0]!, token }, 201)
  })
})

team.delete('/:crm/invites/:invite', async (c) => {
  const { crm: id, invite } = c.req.param()
  await inWorkspace(c.get('userId'), id, 'owner', async (db) => {
    const deleted = isId(invite) && (await db.query('delete from invites where id = $1 and workspace_id = $2', [invite, id])).rowCount
    if (!deleted) throw new Refused(404, 'This invite was already used or cancelled.')
  })
  return c.body(null, 204)
})

// Makes the change, then checks that an owner is left. If not, everything is undone.
async function changeTeam(db: PoolClient, crm: string, person: string, change: () => Promise<{ rowCount: number | null }>) {
  if (!(await change()).rowCount) throw new Refused(404, 'This person is not on the team.')
  const owners = await db.query(`select 1 from members where workspace_id = $1 and role = 'owner'`, [crm])
  if (!owners.rowCount) throw new Refused(409, 'A CRM needs at least one owner. Make someone else an owner first.')
  // Links made by someone who is no longer an owner must stop working, or they could let themselves back in.
  await db.query(
    `delete from invites where workspace_id = $1 and created_by = $2
     and not exists (select 1 from members where workspace_id = $1 and user_id = $2 and role = 'owner')`,
    [crm, person],
  )
}

team.patch('/:crm/members/:person', async (c) => {
  const { crm: id, person } = c.req.param()
  const body = z.object({ role: z.enum(['owner', 'member', 'viewer']) }).safeParse(await c.req.json().catch(() => null))
  return inLockedTeam(c.get('userId'), id, 'owner', async (db) => {
    if (!body.success) return c.json({ message: 'Choose owner, member or viewer.' }, 400)
    await changeTeam(db, id, person, () => db.query('update members set role = $3 where workspace_id = $1 and user_id = $2', [id, person, body.data.role]))
    return c.body(null, 204)
  })
})

// Owners can remove anyone. Everyone can leave.
team.delete('/:crm/members/:person', async (c) => {
  const { crm: id, person } = c.req.param()
  const leaving = person === c.get('userId')
  return inLockedTeam(c.get('userId'), id, leaving ? 'viewer' : 'owner', async (db) => {
    await changeTeam(db, id, person, () => db.query('delete from members where workspace_id = $1 and user_id = $2', [id, person]))
    // They may have been sent any of the waiting links, so someone removed must not be able to use one.
    if (!leaving) await db.query('delete from invites where workspace_id = $1', [id])
    return c.body(null, 204)
  })
})

export const join = new Hono<SignedIn>()
join.use(signedIn)

const usedUp = () => new Refused(404, 'This invite link was already used, cancelled, or is older than 7 days. Ask for a new one.')

join.get('/:token', async (c) => {
  const { rows } = await pool.query<{ name: string; logo: string | null; invitedBy: string; role: Role }>(
    `select w.name, ${logoOf('w.id')}, u.name as "invitedBy", i.role
     from invites i join workspaces w on w.id = i.workspace_id join "user" u on u.id = i.created_by
     where i.token_hash = $1 and i.expires_at > now()`,
    [fingerprint(c.req.param('token'))],
  )
  if (!rows[0]) throw usedUp()
  return c.json(rows[0])
})

join.post('/:token', async (c) => {
  // They are deleted after a day, and the link works only once.
  if (c.get('guest')) throw new Refused(403, 'You are in a demo. Sign in or make an account to use this invite.')
  const id = await transaction(async (db) => {
    // Locked, so a second person with the same link waits, and then finds it gone.
    const { rows } = await db.query<{ id: string; crm: string; role: Role }>(
      'select id, workspace_id as crm, role from invites where token_hash = $1 and expires_at > now() for update',
      [fingerprint(c.req.param('token'))],
    )
    const invite = rows[0]
    if (!invite) throw usedUp()
    const joined = await db.query('insert into members (workspace_id, user_id, role) values ($1, $2, $3) on conflict do nothing', [
      invite.crm,
      c.get('userId'),
      invite.role,
    ])
    // Someone already on the team keeps their role and leaves the link for the person it was meant for.
    if (joined.rowCount) await db.query('delete from invites where id = $1', [invite.id])
    return invite.crm
  })
  return c.json({ id })
})
