import type { PoolClient } from 'pg'
import { isGuest } from './auth.ts'
import type { CrmObject, CrmRecord, Data } from './blueprint.ts'
import { call, Pointless } from './call.ts'
import { env, pool, transaction } from './db.ts'
import { type Mail, mayMail, sendMail, tidy } from './mail.ts'
import { type Action, problemOf, type Rule } from './rule.ts'
import { insideCrm, newestBlueprint } from './workspace.ts'

const TRIES = 5 // after 1, 5, 25 and 125 minutes
const AT_ONCE = 50
const IN_ONE_EMAIL = 5000 // of which the first 50 are listed
const EMAILS_A_DAY = 200 // for one CRM. What all CRMs share is in mail.ts

// When a silence began. As a number, because how Postgres writes a date depends on its settings.
const silence = `'quiet since ' || extract(epoch from greatest(r.updated_at, a.since))`

// Not now, but nothing went wrong either, so it doesn't count as a try. Unless it says so: then it ends after TRIES.
class Later extends Error {
  seconds: number
  isTry: boolean
  constructor(message: string, seconds: number, isTry = false) {
    super(message)
    this.seconds = seconds
    this.isTry = isTry
  }
}

// Is there a rule for this event? Then a run is noted, to be done by `perform`. Asking twice is harmless.
export async function match(event: string): Promise<void> {
  await pool.query(
    `insert into automation_runs (workspace_id, automation_id, record_id, key)
     select a.workspace_id, a.id, e.record_id, 'event ' || e.id
     from events e join automations a on a.workspace_id = e.workspace_id and a.object_id = e.object_id
     where e.id = $1 and a.enabled and e.created_at >= a.since
       and ((a.trigger->>'type' = 'created' and e.kind = 'insert')
         or (a.trigger->>'type' = 'moved' and e.kind = 'update' and e.stage_from is distinct from e.stage_to and e.stage_to::text = a.trigger->>'stageId'))
     on conflict do nothing`,
    [event],
  )
}

// Which leads did nobody change for as long as a rule says? The key is when the silence began, so each silence counts once.
const silent = `from automations a join records r on r.workspace_id = a.workspace_id and r.object_id = a.object_id
     where a.enabled and a.trigger->>'type' = 'quiet'
       and not exists (select 1 from automation_runs u where u.automation_id = a.id and u.record_id = r.id and u.key = ${silence})
       -- Not when a change of the CRM put it in that stage: approving one would email about all of those leads at once.
       and (a.trigger->>'stageId' is null or (r.stage_id::text = a.trigger->>'stageId' and r.stage_before is null))
       and greatest(r.updated_at, a.since) < now() - (a.trigger->>'days')::int * interval '1 day'`

export async function sweep(): Promise<void> {
  const { rows } = await pool.query<Rule & { id: string; crm: string }>(`select distinct a.id, a.workspace_id as crm, a.object_id as "objectId", a.trigger, a.action ${silent}`)
  // A rule whose list or field was removed waits. Once that is back, the silence is still there to report.
  const fitting: string[] = []
  for (const { id, crm, ...rule } of rows) {
    const { blueprint } = await newestBlueprint(pool, crm)
    if (!problemOf(rule, blueprint, await peopleOf(pool, crm))) fitting.push(id)
  }
  if (!fitting.length) return
  await pool.query(
    `insert into automation_runs (workspace_id, automation_id, record_id, key)
     select a.workspace_id, a.id, r.id, ${silence} ${silent} and a.id = any($1)
     on conflict do nothing`,
    [fitting],
  )
}

type World = { email: (mail: Mail) => Promise<void>; call: (url: string, body: unknown) => Promise<void> }
type Person = { id: string; name: string; email: string }
const peopleOf = async (db: Pick<PoolClient, 'query'>, crm: string) =>
  (await db.query<Person>('select u.id, u.name, u.email from members m join "user" u on u.id = m.user_id where m.workspace_id = $1', [crm])).rows
type Todo = { id: string; record: string; tries: number }
type Job = { crm: string; crmName: string; rule: Rule; object: CrmObject; people: Person[]; world: World }
type Result = { status: 'done' | 'skipped'; message: string }

const skipped = (message: string): Result => ({ status: 'skipped', message })

// Does what is waiting for one rule, and returns how many runs that were. The CRM that waited longest for its turn goes first,
// so nobody can keep the others waiting. A run is taken for a minute, so when we stop in the middle it is tried again,
// and two workers never do the same one together.
export async function perform(world: World = { email: sendMail, call }): Promise<number> {
  const { rows: todos } = await pool.query<Todo & { rule: string }>(
    `with next as (
       select a.id, a.action->>'type' like 'email%' as email from automations a
       where exists (select 1 from automation_runs u where u.automation_id = a.id and u.status = 'waiting' and u.next_try <= now())
       order by (select max(b.worked_at) from automations b where b.workspace_id = a.workspace_id), a.worked_at, a.action->>'type' <> 'assign', a.created_at
       limit 1 for update of a skip locked
     ), turn as (
       update automations set worked_at = clock_timestamp() where id in (select id from next)
     ), batch as materialized (
       -- Materialized, or Postgres may ask this again for each row, and then the limit means nothing.
       select id from automation_runs where automation_id = (select id from next) and status = 'waiting' and next_try <= now()
       order by id limit (select case when email then $1::int else $2 end from next) for update skip locked
     )
     update automation_runs set tries = tries + 1, next_try = now() + interval '1 minute' * power(5, tries)
     where id in (select id from batch)
     returning id, record_id as record, tries, automation_id as rule`,
    [IN_ONE_EMAIL, AT_ONCE],
  )
  if (!todos.length) return 0

  const { rows } = await pool.query<{ crm: string; crmName: string; objectId: string; trigger: Rule['trigger']; action: Action; enabled: boolean }>(
    `select a.workspace_id as crm, w.name as "crmName", a.object_id as "objectId", a.trigger, a.action, a.enabled
     from automations a join workspaces w on w.id = a.workspace_id where a.id = $1`,
    [todos[0]!.rule],
  )
  // Deleted a moment ago, and its runs with it.
  if (!rows[0]) return todos.length
  const { crm, crmName, enabled, ...rule } = rows[0]
  if (!enabled) {
    await finish(todos, skipped('The rule was switched off'))
    return todos.length
  }

  // `still`: is it still silent, or still in that stage? After a wait, the reason for a run can be gone.
  const { leads, people, blueprint } = await insideCrm(crm, async (db) => ({
    blueprint: (await newestBlueprint(db, crm)).blueprint,
    leads: (
      await db.query<CrmRecord & { todo: string; still: boolean }>(
        `select u.id as todo, r.id, r.stage_id as "stageId", r.data,
           case a.trigger->>'type' when 'quiet' then u.key = ${silence} and (a.trigger->>'stageId' is null or r.stage_id::text = a.trigger->>'stageId')
             when 'moved' then r.stage_id::text is not distinct from a.trigger->>'stageId' else true end as still
         from automation_runs u join automations a on a.id = u.automation_id join records r on r.id = u.record_id
         where u.workspace_id = $1 and u.id = any($2) order by u.id`,
        [crm, todos.map((t) => t.id)],
      )
    ).rows,
    people: await peopleOf(db, crm),
  }))
  const problem = problemOf(rule, blueprint, people)
  if (problem) {
    // Noted just before the rule stopped fitting. Without the run, `sweep` notes it again once the rule fits.
    if (rule.trigger.type === 'quiet') await pool.query('delete from automation_runs where id = any($1)', [todos.map((t) => t.id)])
    else await finish(todos, { status: 'failed', message: problem })
    return todos.length
  }
  const leadOf = new Map(leads.map((lead) => [lead.todo, lead]))
  await finish(todos.filter((todo) => !leadOf.has(todo.id)), skipped('The lead was deleted'))
  await finish(todos.filter((todo) => leadOf.get(todo.id)?.still === false), skipped('Someone changed the lead in the meantime'))
  const found = todos.flatMap((todo) => (leadOf.get(todo.id)?.still ? [{ todo, lead: leadOf.get(todo.id)! }] : []))
  const job: Job = { crm, crmName, rule, object: blueprint.objects.find((o) => o.id === rule.objectId)!, people, world }
  if (found.length) await act[rule.action.type](job, found, todos[0]!.rule)
  return todos.length
}

type Found = { todo: Todo; lead: CrmRecord }[]

async function finish(todos: Todo[], { status, message }: { status: 'done' | 'skipped' | 'failed'; message: string }) {
  if (todos.length) await pool.query('update automation_runs set status = $2, message = $3 where id = any($1)', [todos.map((t) => t.id), status, message.slice(0, 300)])
}

const postpone = (todos: Todo[], { message, seconds, isTry }: Later) =>
  pool.query(`update automation_runs set tries = tries - $4::int, next_try = now() + $3 * interval '1 second', message = $2 where id = any($1)`, [todos.map((t) => t.id), message, seconds, isTry ? 0 : 1])

// Runs one piece of work for these leads and notes how it went. What failed stays waiting until it had all its tries.
// Returns if it worked.
async function attempt(found: Found, work: () => Promise<Result>): Promise<boolean> {
  const todos = found.map((f) => f.todo)
  try {
    await finish(todos, await work())
    return true
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong'
    const last = (todo: Todo) => error instanceof Pointless || (todo.tries >= TRIES && !(error instanceof Later && !error.isTry))
    await finish(todos.filter(last), { status: 'failed', message })
    if (error instanceof Later) await postpone(todos.filter((t) => !last(t)), error)
    else await pool.query('update automation_runs set message = $2 where id = any($1)', [todos.filter((t) => !last(t)).map((t) => t.id), message.slice(0, 300)])
    return false
  }
}

const act = {
  async assign({ crm, rule, people }: Job, found: Found) {
    const { fieldId, userId } = rule.action as Extract<Action, { type: 'assign' }>
    const { name } = people.find((p) => p.id === userId)!
    for (const one of found) {
      await attempt([one], () =>
        insideCrm(crm, async (db) => {
          // A new lead that someone already has stays with them. updated_at stays too, because no person did this.
          const { rowCount } = await db.query(
            `update records set data = data || jsonb_build_object($3::text, $4::text)
             where id = $1 and workspace_id = $2 and data->>$3 is distinct from $4 and ($5 or data->>$3 is null)`,
            [one.lead.id, crm, fieldId, userId, rule.trigger.type !== 'created'],
          )
          return rowCount ? { status: 'done', message: `Given to ${name}` } : skipped('Someone already has this lead')
        }),
      )
    }
  },

  async email(job: Job, found: Found) {
    const { userId } = job.rule.action as Extract<Action, { type: 'email' }>
    await attempt(found, () => email(job, job.people.find((p) => p.id === userId)!, found))
  },

  async emailAssigned(job: Job, found: Found) {
    const { fieldId } = job.rule.action as Extract<Action, { type: 'emailAssigned' }>
    // Another rule is about to give some of these leads to someone. That person should get the email.
    const { rows } = await pool.query<{ record: string }>(
      `select u.record_id as record from automation_runs u join automations a on a.id = u.automation_id
       where u.workspace_id = $1 and u.status = 'waiting' and a.enabled and a.action->>'type' = 'assign' and u.record_id = any($2)`,
      [job.crm, found.map((f) => f.lead.id)],
    )
    const soon = new Set(rows.map((r) => r.record))
    await postpone(found.filter((f) => soon.has(f.lead.id)).map((f) => f.todo), new Later('The lead is being given to someone first', 5))
    found = found.filter((f) => !soon.has(f.lead.id))
    for (const [userId, theirs] of Map.groupBy(found, ({ lead }) => lead.data[fieldId])) {
      const person = job.people.find((p) => p.id === userId)
      await attempt(theirs, async () => (person ? email(job, person, theirs) : skipped('Nobody has this lead, so there was no one to email')))
    }
  },

  async call({ rule, object, crmName, people, world }: Job, found: Found, ruleId: string) {
    const { url } = rule.action as Extract<Action, { type: 'call' }>
    const readable = (data: Data) =>
      Object.fromEntries(
        object.fields.filter((f) => data[f.id] !== undefined).map((f) => [f.name, f.type === 'person' ? (people.find((p) => p.id === data[f.id])?.name ?? 'Former teammate') : data[f.id]]),
      )
    const worked = await Promise.all(
      found.map((one) =>
        attempt([one], async () => {
          const { id, data } = one.lead
          await world.call(url, { when: rule.trigger.type, crm: crmName, list: object.plural, lead: { id, stage: stageOf(object, one.lead), fields: readable(data) } })
          return { status: 'done', message: `Sent to ${new URL(url).hostname}` }
        }),
      ),
    )
    // Nobody answers there now, so the other leads need not all find that out.
    if (!worked.includes(true)) await pool.query(`update automation_runs set next_try = now() + interval '5 minutes' where automation_id = $1 and status = 'waiting' and next_try <= now()`, [ruleId])
  },
}

const stageOf = (object: CrmObject, { stageId }: CrmRecord) => object.stages.find((s) => s.id === stageId)?.name ?? null

async function email({ crm, crmName, rule, object, world }: Job, person: Person, found: Found): Promise<Result> {
  if (isGuest(person.email)) return skipped('Guests get no email')
  const title = object.fields[0]!
  const contacts = object.fields.filter((f) => f.type === 'phone' || f.type === 'email')
  const leads = found.slice(0, AT_ONCE).map(({ lead }) => {
    const lines = contacts.filter((f) => lead.data[f.id] !== undefined).map((f) => `${f.name}: ${tidy(lead.data[f.id], f.type === 'email')}`)
    const stage = stageOf(object, lead)
    return [tidy(lead.data[title.id]), ...(stage ? [`Stage: ${stage}`] : []), ...lines].join('\n')
  })
  if (found.length > AT_ONCE) leads.push(`and ${found.length - AT_ONCE} more`)
  const { trigger } = rule
  const one = found.length === 1 ? tidy(found[0]!.lead.data[title.id]) : undefined
  const many = `${found.length} leads in ${object.plural}`
  const stage = 'stageId' in trigger ? object.stages.find((s) => s.id === trigger.stageId)?.name : undefined
  const subject =
    trigger.type === 'created'
      ? one ? `New lead: ${one}` : `${found.length} new leads in ${object.plural}`
      : trigger.type === 'moved'
        ? `${one ? `${one} is` : `${many} are`} now at ${stage}`
        : `${one ? `${one} has` : `${many} have`} been waiting for ${trigger.days} ${trigger.days === 1 ? 'day' : 'days'}`
  const text = `Hello ${tidy(person.name)},

${subject}.

${leads.join('\n\n')}

Open the list: ${new URL(`/w/${crm}?object=${object.id}`, env('BETTER_AUTH_URL'))}

You get this because of an automation in ${crmName}. An owner can switch it off on the Automations page.`

  await countEmail(crm)
  await world.email({ to: person.email, subject, text }).catch(async (error) => {
    console.error('An email could not be sent:', error instanceof Error ? error.message : error)
    await pool.query('update workspaces set emailed = greatest(emailed - 1, 0) where id = $1', [crm])
    await mayMail('automation', -1)
    throw new Error('The email could not be sent')
  })
  return { status: 'done', message: `Emailed ${person.name}` }
}

// Counted before sending and in one step, so two at once can't both be the last one. When one of the two limits says no, neither counts it.
const countEmail = (crm: string) =>
  transaction(async (db) => {
    const { rowCount } = await db.query(
      `update workspaces set
         emailed = case when emailed_since > now() - interval '24 hours' then emailed + 1 else 1 end,
         emailed_since = case when emailed_since > now() - interval '24 hours' then emailed_since else now() end
       where id = $1 and (emailed < $2 or emailed_since <= now() - interval '24 hours')`,
      [crm, EMAILS_A_DAY],
    )
    // Later they all go into one email, so nothing is lost.
    if (!rowCount) throw new Later(`Today’s ${EMAILS_A_DAY} emails are used up`, 3600)
    if (await mayMail('automation', 1, db)) return
    // The count of the whole site starts again when the day does. Someone else may use it up again, so this ends after some days.
    const { rows } = await db.query<{ seconds: number }>('select ceil(extract(epoch from (current_date + 1)::timestamptz - now()))::int + 60 as seconds')
    throw new Later('The emails that all CRMs share are used up for today', rows[0]!.seconds, true)
  })
