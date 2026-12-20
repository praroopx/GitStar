import type { Blueprint, CrmObject, CrmRecord, Data } from './blueprint.ts'
import { call, Pointless } from './call.ts'
import { env, pool } from './db.ts'
import { type Mail, sendMail } from './mail.ts'
import { type Action, problemOf, type Rule } from './rule.ts'
import { insideCrm } from './workspace.ts'

const TRIES = 5 // after 1, 5, 25 and 125 minutes
const AT_ONCE = 50
const EMAILED_A_DAY = 200 // leads, for one CRM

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
export async function sweep(): Promise<void> {
  await pool.query(
    `insert into automation_runs (workspace_id, automation_id, record_id, key)
     select a.workspace_id, a.id, r.id, 'quiet since ' || greatest(r.updated_at, a.since)
     from automations a join records r on r.workspace_id = a.workspace_id and r.object_id = a.object_id
     where a.enabled and a.trigger->>'type' = 'quiet'
       and not exists (select 1 from automation_runs u where u.automation_id = a.id and u.record_id = r.id and u.key = 'quiet since ' || greatest(r.updated_at, a.since))
       and (a.trigger->>'stageId' is null or r.stage_id::text = a.trigger->>'stageId')
       and greatest(r.updated_at, a.since) < now() - (a.trigger->>'days')::int * interval '1 day'
     on conflict do nothing`,
  )
}

type World = { email: (mail: Mail) => Promise<void>; call: (url: string, body: unknown) => Promise<void> }
type Person = { id: string; name: string; email: string }
type Todo = { id: string; record: string; tries: number }
type Job = { crm: string; crmName: string; rule: Rule; object: CrmObject; people: Person[]; world: World }
type Result = { status: 'done' | 'skipped'; message: string }

const skipped = (message: string): Result => ({ status: 'skipped', message })

// Does what is waiting for one rule, and returns how many runs that were. A run is taken for a minute first,
// so when we stop in the middle it is tried again, and two workers never do the same one together.
export async function perform(world: World = { email: sendMail, call }): Promise<number> {
  const { rows: todos } = await pool.query<Todo & { rule: string }>(
    `update automation_runs set tries = tries + 1, next_try = now() + interval '1 minute' * power(5, tries)
     where id in (
       select id from automation_runs where status = 'waiting' and next_try <= now()
         and automation_id = (select automation_id from automation_runs where status = 'waiting' and next_try <= now() order by next_try, id limit 1)
       order by id limit $1 for update skip locked)
     returning id, record_id as record, tries, automation_id as rule`,
    [AT_ONCE],
  )
  if (!todos.length) return 0

  const { rows } = await pool.query<{ crm: string; crmName: string; objectId: string; trigger: Rule['trigger']; action: Action; enabled: boolean; blueprint: Blueprint }>(
    `select a.workspace_id as crm, w.name as "crmName", a.object_id as "objectId", a.trigger, a.action, a.enabled, b.definition as blueprint
     from automations a join workspaces w on w.id = a.workspace_id join blueprints b on b.workspace_id = a.workspace_id
     where a.id = $1 order by b.version desc limit 1`,
    [todos[0]!.rule],
  )
  // Deleted a moment ago, and its runs with it.
  if (!rows[0]) return todos.length
  const { crm, crmName, enabled, blueprint, ...rule } = rows[0]
  if (!enabled) {
    await finish(todos, skipped('The rule was switched off'))
    return todos.length
  }

  const { leads, people } = await insideCrm(crm, async (db) => ({
    leads: (await db.query<CrmRecord>('select id, stage_id as "stageId", data from records where workspace_id = $1 and id = any($2)', [crm, todos.map((t) => t.record)])).rows,
    people: (await db.query<Person>('select u.id, u.name, u.email from members m join "user" u on u.id = m.user_id where m.workspace_id = $1', [crm])).rows,
  }))
  const problem = problemOf(rule, blueprint, people)
  if (problem) {
    await finish(todos, { status: 'failed', message: problem })
    return todos.length
  }
  const job: Job = { crm, crmName, rule, object: blueprint.objects.find((o) => o.id === rule.objectId)!, people, world }
  const found = todos.flatMap((todo) => leads.filter((lead) => lead.id === todo.record).map((lead) => ({ todo, lead })))
  await finish(todos.filter((todo) => !found.some((f) => f.todo === todo)), skipped('The lead was deleted'))
  if (found.length) await act[rule.action.type](job, found)
  return todos.length
}

type Found = { todo: Todo; lead: CrmRecord }[]

async function finish(todos: Todo[], { status, message }: { status: 'done' | 'skipped' | 'failed'; message: string }) {
  if (todos.length) await pool.query('update automation_runs set status = $2, message = $3 where id = any($1)', [todos.map((t) => t.id), status, message.slice(0, 300)])
}

// Runs one piece of work for these leads and notes how it went. What failed stays waiting until it had all its tries.
async function attempt(found: Found, work: () => Promise<Result>) {
  const todos = found.map((f) => f.todo)
  try {
    await finish(todos, await work())
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Something went wrong'
    const last = (todo: Todo) => error instanceof Pointless || todo.tries >= TRIES
    await finish(todos.filter(last), { status: 'failed', message })
    await pool.query('update automation_runs set message = $2 where id = any($1)', [todos.filter((t) => !last(t)).map((t) => t.id), message.slice(0, 300)])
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
    for (const [userId, theirs] of Map.groupBy(found, ({ lead }) => lead.data[fieldId])) {
      const person = job.people.find((p) => p.id === userId)
      await attempt(theirs, async () => (person ? email(job, person, theirs) : skipped('Nobody has this lead, so there was no one to email')))
    }
  },

  async call({ rule, object, crmName, people, world }: Job, found: Found) {
    const { url } = rule.action as Extract<Action, { type: 'call' }>
    const readable = (data: Data) =>
      Object.fromEntries(
        object.fields.filter((f) => data[f.id] !== undefined).map((f) => [f.name, f.type === 'person' ? (people.find((p) => p.id === data[f.id])?.name ?? 'Former teammate') : data[f.id]]),
      )
    await Promise.all(
      found.map((one) =>
        attempt([one], async () => {
          const { id, data } = one.lead
          await world.call(url, { when: rule.trigger.type, crm: crmName, list: object.plural, lead: { id, stage: stageOf(object, one.lead), fields: readable(data) } })
          return { status: 'done', message: `Sent to ${new URL(url).hostname}` }
        }),
      ),
    )
  },
}

const stageOf = (object: CrmObject, { stageId }: CrmRecord) => object.stages.find((s) => s.id === stageId)?.name ?? null

async function email({ crm, crmName, rule, object, world }: Job, person: Person, found: Found): Promise<Result> {
  const { rows } = await pool.query<{ sent: number }>(
    `select count(*)::int as sent from automation_runs u join automations a on a.id = u.automation_id
     where u.workspace_id = $1 and u.status = 'done' and a.action->>'type' like 'email%' and u.created_at > now() - interval '24 hours'`,
    [crm],
  )
  if (rows[0]!.sent >= EMAILED_A_DAY) throw new Pointless(`Not sent: this CRM already emailed about ${EMAILED_A_DAY} leads today`)

  const title = object.fields[0]!
  const contacts = object.fields.filter((f) => f.type === 'phone' || f.type === 'email')
  const leads = found.map(({ lead }) => {
    const lines = contacts.filter((f) => lead.data[f.id] !== undefined).map((f) => `${f.name}: ${lead.data[f.id]}`)
    const stage = stageOf(object, lead)
    return [String(lead.data[title.id]), ...(stage ? [`Stage: ${stage}`] : []), ...lines].join('\n')
  })
  const { trigger } = rule
  const one = found.length === 1 ? String(found[0]!.lead.data[title.id]) : undefined
  const many = `${found.length} leads in ${object.plural}`
  const stage = 'stageId' in trigger ? object.stages.find((s) => s.id === trigger.stageId)?.name : undefined
  const subject =
    trigger.type === 'created'
      ? one ? `New lead: ${one}` : `${found.length} new leads in ${object.plural}`
      : trigger.type === 'moved'
        ? `${one ? `${one} is` : `${many} are`} now at ${stage}`
        : `${one ? `${one} has` : `${many} have`} been waiting for ${trigger.days} ${trigger.days === 1 ? 'day' : 'days'}`
  const text = `Hello ${person.name},

${subject}.

${leads.join('\n\n')}

Open the list: ${new URL(`/w/${crm}?object=${object.id}`, env('BETTER_AUTH_URL'))}

You get this because of an automation in ${crmName}. An owner can switch it off on the Automations page.`
  await world.email({ to: person.email, subject, text }).catch((error) => {
    console.error('An email could not be sent:', error instanceof Error ? error.message : error)
    throw new Error('The email could not be sent')
  })
  return { status: 'done', message: `Emailed ${person.name}` }
}
