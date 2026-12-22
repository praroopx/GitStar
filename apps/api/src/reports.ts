// Someone who sees a website that should not be there can tell whoever runs the site. scripts/website.ts lists these and acts on them.
import { Hono } from 'hono'
import { z } from 'zod'
import { env, pool } from './db.ts'
import { mayMail, sendMail, tidy } from './mail.ts'
import { findPublished } from './sites.ts'
import { perAddress, tooBig } from './visitors.ts'

const ONE_SITE_A_DAY = 50
const visitorMayReport = perAddress(5, 60 * 60_000)

export type Report = { reason: string; details: string | null; email: string | null }

const text = (max: number, tooLong: string) => z.string().transform((t) => t.toWellFormed().replaceAll('\0', '').trim()).pipe(z.string().max(max, tooLong))
const NewReport = z.object({
  reason: z.enum(['scam', 'pretending', 'private', 'harmful', 'other'], 'Choose what is wrong.'),
  details: text(1000, 'Use at most 1,000 characters.').optional(),
  email: text(254, 'This email address is too long.').pipe(z.literal('').or(z.email('Enter an email address, or leave this empty.'))).optional(),
})

export const reports = new Hono()

reports.post('/', tooBig, async (c) => {
  const body = (await c.req.json().catch(() => null)) as { site?: unknown } | null
  const { crm, slug, site } = await findPublished(String(body?.site))
  const { data, error } = NewReport.safeParse(body)
  if (!data) {
    const fields = Object.fromEntries(error.issues.map(({ path, message }) => [path.join('.'), message]))
    return c.json({ message: 'Please check the marked fields.', fields }, 400)
  }
  if (!visitorMayReport(c)) return c.json({ message: 'Many reports were sent from here. Please try again in an hour.' }, 429)
  const report: Report = { reason: data.reason, details: data.details || null, email: data.email || null }
  const { rowCount } = await pool.query(
    `insert into reports (workspace_id, reason, details, email)
     select $1, $2, $3, $4 where (select count(*) from reports where workspace_id = $1 and created_at > now() - interval '24 hours') < $5`,
    [crm, report.reason, report.details, report.email, ONE_SITE_A_DAY],
  )
  if (!rowCount) return c.json({ message: 'This website was reported many times today, so we know about it. Thank you.' }, 429)
  // It is saved, so nothing that goes wrong from here is a problem for who reports.
  await tellOperator(slug, site.title, report).catch(log)
  return c.body(null, 201)
})

const log = (error: unknown) => console.error('A report could not be mailed:', error instanceof Error ? error.message : error)

async function tellOperator(slug: string, title: string, report: Report) {
  const to = process.env.CONTACT_EMAIL
  if (!to || !(await mayMail('report', 1))) return
  // Not awaited, because a mail server can be slow.
  sendMail({
    to,
    subject: `A website was reported: ${tidy(title)}`,
    text: `Someone reported a website.

${tidy(title)}
${addressOf(slug)}

${say(report)}

Look at the website first. To take it offline, run this in apps/api:
bun scripts/website.ts off ${slug}

To let it stay and close its reports:
bun scripts/website.ts on ${slug}`,
  }).catch(log)
}

export const addressOf = (slug: string) => new URL(`/s/${slug}`, env('BETTER_AUTH_URL')).href

// Written by strangers, so each line is marked as theirs and `tidy` takes out links and codes that a terminal would obey.
export function say({ reason, details, email }: Report): string {
  const lines = details?.match(/.{1,80}(?=\s|$)|.{1,80}/gsu) ?? []
  return [`Reason: ${reason}`, `From: ${email ? tidy(email, true) : 'someone who left no email address'}`, ...lines.map((line) => `> ${tidy(line)}`)].join('\n')
}
