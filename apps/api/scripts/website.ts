// For whoever runs the site. Lists what visitors reported, takes a website offline, and brings it back:
//   bun scripts/website.ts reports
//   bun scripts/website.ts off <address>
//   bun scripts/website.ts on <address>
// While a website is offline its owner keeps the CRM and the leads, but can't publish any website (see 012_reports.sql).
import { pool, transaction } from '../src/db.ts'
import { tidy } from '../src/mail.ts'
import { addressOf, type Report, say } from '../src/reports.ts'

type Website = { crm: string; title: string; slug: string; published: boolean }
const website = `sites.workspace_id as crm, sites.definition->>'title' as title, sites.slug, sites.published`
const about = ({ title, slug }: Website) => `${tidy(title)}\n${addressOf(slug)}`

async function reports() {
  const { rows } = await pool.query<Website & { all: (Report & { at: string })[] }>(
    `select ${website}, jsonb_agg(jsonb_build_object('at', r.created_at, 'reason', r.reason, 'details', r.details, 'email', r.email) order by r.created_at) as all
     from reports r join sites using (workspace_id) where not r.handled group by sites.workspace_id order by max(r.created_at) desc`,
  )
  if (!rows.length) return 'No open reports.'
  return rows.map((site) => [about(site), ...site.all.map((report) => `${new Date(report.at).toISOString().slice(0, 16).replace('T', ' ')} UTC\n${say(report)}`)].join('\n\n')).join('\n\n----\n\n')
}

// Both answers close the reports: someone looked at it and decided.
async function change(address: string, offline: boolean) {
  const slug = address.split('/').pop()
  const site = await transaction(async (db) => {
    const { rows } = await db.query<Website>(
      `update sites set offline_since = case when $2 then coalesce(offline_since, now()) end where slug = $1 returning ${website}`,
      [slug, offline],
    )
    if (rows[0]) await db.query('update reports set handled = true where workspace_id = $1', [rows[0].crm])
    return rows[0]
  })
  if (!site) throw new Error(`There is no website "${tidy(address)}".`)
  const { rows } = await pool.query<Website>(
    `select ${website} from sites where ${offline ? 'published and offline_since is null' : 'offline_since is not null'} and workspace_id in (
       select theirs.workspace_id from members theirs join members its using (user_id) where its.workspace_id = $1 and its.role = 'owner' and theirs.role = 'owner')`,
    [site.crm],
  )
  if (!offline) {
    const held = rows.length ? ['The same owner can’t publish any website while these are offline:', ...rows.map(about)] : []
    return [`${about(site)}\n\n${site.published ? 'This website is online.' : held.length ? 'This website is not published.' : 'The owner may publish this website again. It is not published now.'}`, ...held].join('\n\n')
  }
  return [`${about(site)}\n\nThis website is offline. Its owner can’t publish it, or any other one, until you bring it back.`, ...(rows.length ? ['The same owner still has these online:', ...rows.map(about)] : [])].join('\n\n')
}

const [what, address] = process.argv.slice(2)
try {
  if (what === 'reports') console.log(await reports())
  else if ((what === 'off' || what === 'on') && address) console.log(await change(address, what === 'off'))
  else throw new Error('Use: bun scripts/website.ts reports, off <address> or on <address>')
} catch (error) {
  console.error((error as Error).message)
  process.exitCode = 1
}
await pool.end()
