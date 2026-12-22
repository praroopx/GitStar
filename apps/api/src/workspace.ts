import { createMiddleware } from 'hono/factory'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { auth, isGuest } from './auth.ts'
import { type Blueprint, type CrmRecord, type Role, visible, visibleLead } from './blueprint.ts'
import { transaction } from './db.ts'

export const isId = (text: string) => z.uuid().safeParse(text).success

// Thrown to stop a request with this answer. app.ts turns it into a response.
export class Refused extends Error {
  status: 403 | 404 | 409
  constructor(status: 403 | 404 | 409, message: string) {
    super(message)
    this.status = status
  }
}

export type SignedIn = { Variables: { userId: string; guest: boolean } }

export const signedIn = createMiddleware<SignedIn>(async (c, next) => {
  const session = await auth.api.getSession({ headers: c.req.raw.headers })
  if (!session) return c.json({ message: 'Please sign in again.' }, 401)
  c.set('userId', session.user.id)
  c.set('guest', isGuest(session.user.email))
  await next()
})

const notFound = () => new Refused(404, 'This CRM was not found, or you no longer have access to it.')
const power: Record<Role, number> = { viewer: 0, member: 1, owner: 2 }

// Held until the end of the transaction. While someone changes the team or the CRM, others who do that wait, and so does
// everyone who puts a lead in a stage ("share", any number of them together), or it could end up in a stage that is being removed.
// "no key": people who are joining don't have to wait for this, which could otherwise block both forever.
type Lock = 'no key update' | 'share'
const lockCrm = (db: PoolClient, id: string, lock: Lock) => db.query(`select 1 from workspaces where id = $1 for ${lock}`, [id])

// The only way to work inside a CRM. It checks that this person belongs to it with at least the role needed,
// then switches to a database role that can see this one CRM and nothing else (see 002_teams.sql).
export function inWorkspace<T>(userId: string, id: string, needs: Role, work: (db: PoolClient, role: Role) => Promise<T>, lock?: Lock): Promise<T> {
  return transaction(async (db) => {
    if (lock && isId(id)) await lockCrm(db, id, lock)
    const { rows } = isId(id)
      ? await db.query<{ role: Role }>('select role from members where workspace_id = $1 and user_id = $2', [id, userId])
      : { rows: [] }
    const role = rows[0]?.role
    if (!role) throw notFound()
    if (power[role] < power[needs]) throw new Refused(403, needs === 'owner' ? 'Only an owner can do this.' : 'You can look at this CRM, but not change it.')
    await limitTo(db, id, 'crm_app', userId)
    return work(db, role)
  })
}

// The only place that loads a blueprint. `blueprint` is what people work with. `whole` also has what was removed,
// so it never leaves the server.
export async function newestBlueprint(db: Pick<PoolClient, 'query'>, id: string): Promise<{ version: number; blueprint: Blueprint; whole: Blueprint }> {
  const { rows } = await db.query<{ version: number; whole: Blueprint }>('select version, definition as whole from blueprints where workspace_id = $1 order by version desc limit 1', [id])
  if (!rows[0]) throw notFound()
  return { ...rows[0], blueprint: visible(rows[0].whole) }
}

// For visitors to a published website, who have no account. The database role can add a record to this one CRM.
// It can't read, change or delete anything, so don't use "returning" (see 003_sites.sql), and it is told the blueprint.
export const asVisitor = <T>(id: string, work: (db: PoolClient, blueprint: Blueprint) => Promise<T>): Promise<T> =>
  transaction(async (db) => {
    await lockCrm(db, id, 'share')
    const { blueprint } = await newestBlueprint(db, id)
    await limitTo(db, id, 'crm_visitor')
    return work(db, blueprint)
  })

// For our own programs, which work for a CRM and for nobody in particular. No person is checked here.
export const insideCrm = <T>(id: string, work: (db: PoolClient) => Promise<T>): Promise<T> =>
  transaction(async (db) => {
    await limitTo(db, id, 'crm_app')
    return work(db)
  })

// One lead for the people who are looking at this CRM now. live.ts checks who they are.
export const readLead = (id: string, record: string): Promise<CrmRecord | null> =>
  insideCrm(id, async (db) => {
    const { rows } = await db.query<CrmRecord & { objectId: string }>('select id, stage_id as "stageId", data, object_id as "objectId" from records where id = $1 and workspace_id = $2', [record, id])
    if (!rows[0]) return null
    const { objectId, ...lead } = rows[0]
    const object = (await newestBlueprint(db, id)).blueprint.objects.find((o) => o.id === objectId)
    return object ? visibleLead(object, lead) : null
  })

// All end with the transaction, so nothing stays switched on for the next request on this connection.
async function limitTo(db: PoolClient, id: string, role: 'crm_app' | 'crm_visitor', userId = '') {
  // The user is only for events, which note who made a change (see 004_events.sql).
  await db.query(`select set_config('app.workspace_id', $1, true), set_config('app.user_id', $2, true)`, [id, userId])
  await db.query(`set local role ${role}`)
}

// For changing who is on the team. One change at a time, and the role is read only after the one before has finished.
// Otherwise two owners could remove each other, or someone being removed could still make an invite link.
export const inLockedTeam: typeof inWorkspace = (userId, id, needs, work) => inWorkspace(userId, id, needs, work, 'no key update')
