import { createHash, randomBytes } from 'node:crypto'
import { Hono } from 'hono'
import { html } from 'hono/html'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import type { Role } from './blueprint.ts'
import { logoOf } from './brand.ts'
import { isGuest } from './auth.ts'
import { env, pool, transaction } from './db.ts'
import { type Mail, mayMail, sendMail, tidy } from './mail.ts'
import { inLockedTeam, inWorkspace, isId, Refused, type SignedIn, signedIn } from './workspace.ts'

export type TeamMember = { id: string; name: string; email: string; role: Role }
export type Invite = { id: string; role: Role; email: string | null; expiresAt: string }

const AT_ONCE = 20
const EMAILS_A_DAY = 50
// Without a mail service, emails only arrive in Mailpit from docker-compose.yml (see mail.ts).
const testInbox = process.env.SMTP_URL ? null : 'http://localhost:8452'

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
        `select id, role, email, expires_at as "expiresAt" from invites where workspace_id = $1 and expires_at > now() order by expires_at desc, id`,
        [id],
      )
      return { role, members: members.rows, invites: role === 'owner' ? invites.rows : [], testInbox }
    }),
  )
})

const newInvite = z.object({
  role: z.enum(['owner', 'member', 'viewer'], 'Choose owner, member or viewer.'),
  emails: z
    .array(z.string('Write at least one email address.').trim().toLowerCase(), 'Write at least one email address.')
    .min(1, 'Write at least one email address.')
    .max(AT_ONCE, `You can invite ${AT_ONCE} people at a time.`)
    .optional(),
})

// Without emails it makes one link, for the owner to send. With emails, everyone gets their own link from us.
team.post('/:crm/invites', async (c) => {
  const id = c.req.param('crm')
  const userId = c.get('userId')
  const parsed = newInvite.safeParse(await c.req.json().catch(() => ({})))
  const made = await inLockedTeam(userId, id, 'owner', async (db) => {
    if (!parsed.success) return c.json({ message: parsed.error.issues[0]!.message }, 400)
    const { role, emails } = parsed.data
    const add = async (email: string | null) => {
      const token = randomBytes(24).toString('base64url')
      const { rows } = await db.query<Invite>(
        'insert into invites (workspace_id, role, email, token_hash, created_by) values ($1, $2, $3, $4, $5) returning id, role, email, expires_at as "expiresAt"',
        [id, role, email, fingerprint(token), userId],
      )
      return { ...rows[0]!, token }
    }
    if (!emails) return c.json(await add(null), 201)

    if (c.get('guest')) throw new Refused(403, 'A demo sends no emails. Make a link instead, or make an account, it is free.')
    const wrong = emails.find((email) => !z.email().safeParse(email).success || isGuest(email))
    if (wrong !== undefined) return c.json({ message: wrong ? `"${wrong}" is not an email address.` : 'Write at least one email address.' }, 400)
    const team = await db.query<{ id: string; name: string; email: string; crm: string }>(
      'select u.id, u.name, u.email, w.name as crm from members m join "user" u on u.id = m.user_id join workspaces w on w.id = m.workspace_id where w.id = $1',
      [id],
    )
    const everyone = [...new Set(emails)]
    const already = everyone.filter((email) => team.rows.some((person) => person.email === email))
    const people = everyone.filter((email) => !already.includes(email))

    // The same owner can do this in two CRMs at once, and only one of them is locked here.
    await db.query(`select pg_advisory_xact_lock(hashtext('invites of ' || $1))`, [userId])
    await db.query(`delete from invite_emails where user_id = $1 and created_at < now() - interval '24 hours'`, [userId])
    const { rows } = await db.query<{ sent: number }>('select count(*)::int as sent from invite_emails where user_id = $1', [userId])
    if (rows[0]!.sent + people.length > EMAILS_A_DAY) {
      return c.json({ message: `You can send ${EMAILS_A_DAY} invites by email in a day, and ${rows[0]!.sent} are sent. Make a link instead, or try again tomorrow.` }, 429)
    }
    if (!(await mayMail('invite', people.length, db))) return c.json({ message: 'We can’t send more invites by email today. Make a link instead and send it yourself, it works the same way.' }, 429)
    await db.query('insert into invite_emails (user_id) select $1 from generate_series(1, $2::int)', [userId, people.length])
    await db.query('delete from invites where workspace_id = $1 and email = any($2)', [id, people])
    const invites = []
    for (const email of people) invites.push(await add(email))
    const me = team.rows.find((person) => person.id === userId)!
    return { invites, already, from: { name: me.name, crm: me.crm } }
  })
  if (made instanceof Response) return made

  // Only now, when the links work, and so that nobody waits for a slow mail server while the team is locked.
  const { from, already } = made
  const invites = await Promise.all(
    made.invites.map(async (invite) => {
      const sent = await sendMail(inviteMail(invite.email!, from, invite.role, invite.token)).then(
        () => true,
        (error) => {
          console.error('An invite could not be sent:', error instanceof Error ? error.message : error)
          return false
        },
      )
      return { ...invite, sent }
    }),
  )
  return c.json({ invites, already }, 201)
})

const may: Record<Role, string> = {
  owner: 'As an owner you can do everything, and manage the team.',
  member: 'As a member you can add, change and delete leads.',
  viewer: 'As a viewer you can look at everything, but not change it.',
}

function inviteMail(to: string, from: { name: string; crm: string }, role: Role, token: string): Mail {
  const [name, crm] = [tidy(from.name), tidy(from.crm)]
  const link = new URL(`/join/${token}`, env('BETTER_AUTH_URL')).href
  const subject = `${name} invited you to ${crm}`
  const small = `The link works once, for 7 days. If you don’t know ${name}, ignore this email.`
  return {
    to,
    subject,
    text: `${subject}.\n\n${may[role]}\n\nJoin: ${link}\n\n${small}`,
    // Mail programs know only styles written on the element itself.
    html: String(html`<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 20px;background:#ffffff;color:#111111;font:16px/1.5 'Instrument Sans',Helvetica,Arial,sans-serif">
    <div style="max-width:480px;margin:0 auto">
      <p style="margin:0 0 32px;font-weight:700">Zapfront</p>
      <h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:600">${subject}</h1>
      <p style="margin:0 0 28px">${may[role]}</p>
      <p style="margin:0 0 28px"><a href="${link}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#0c5a4a;color:#ffffff;font-weight:600;text-decoration:none">Join ${crm}</a></p>
      <p style="margin:0;color:#555555;font-size:14px">${small}</p>
    </div>
  </body>
</html>`),
  }
}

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

const usedUp = () => new Refused(404, 'This invite link was already used, cancelled, or is older than 7 days. Ask for a new one.')

// Without signing in: who opens the link should see what it is before making an account. The link itself is the secret.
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

join.post('/:token', signedIn, async (c) => {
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
