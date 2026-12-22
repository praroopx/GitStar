import { html } from 'hono/html'
import { createTransport } from 'nodemailer'
import type { PoolClient } from 'pg'
import { pool } from './db.ts'

export type Mail = { to: string; subject: string; text: string; html?: string }

// Without settings, emails go to Mailpit from docker-compose.yml, which shows them and sends nothing.
export const testInbox = process.env.SMTP_URL ? null : 'http://localhost:8452'
const transport = createTransport({
  url: process.env.SMTP_URL ?? 'smtp://127.0.0.1:2452',
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 20_000,
})

export const sendMail = async (mail: Mail): Promise<void> => {
  await transport.sendMail({ from: process.env.MAIL_FROM ?? 'Zapfront <hello@zapfront.example>', ...mail })
}

// Names in our emails are typed by strangers, such as in the form on a website. They must not look like something we wrote: no lines of their own,
// and no links. Mail programs also make a link of a name with a dot in it, so only an email field keeps those.
export const tidy = (value: unknown, keepDots = false) => {
  const text = String(value).replace(/[\s\p{Cc}\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim()
  const safe = keepDots ? text : text.replaceAll('://', ' ').replace(/\.(?=[\p{L}\p{N}])/gu, '. ')
  return safe.length > 100 ? `${safe.slice(0, 99).toWellFormed()}…` : safe
}

type Link = { words: string; href: string }
type Letter = { to: string; subject: string; about: string; button: Link; other?: Link; small: string }

// How every email with a link in it looks. Names in it must be tidy.
export const letter = ({ to, subject, about, button, other, small }: Letter): Mail => ({
  to,
  subject,
  text: [`${subject}.`, about, ...[button, other].flatMap((link) => (link ? [`${link.words}: ${link.href}`] : [])), small].join('\n\n'),
  // Mail programs know only styles written on the element itself.
  html: String(html`<!doctype html>
<html lang="en">
  <body style="margin:0;padding:32px 20px;background:#ffffff;color:#111111;font:16px/1.5 'Instrument Sans',Helvetica,Arial,sans-serif">
    <div style="max-width:480px;margin:0 auto">
      <p style="margin:0 0 32px;font-weight:700">Zapfront</p>
      <h1 style="margin:0 0 12px;font-size:26px;line-height:1.2;font-weight:600">${subject}</h1>
      <p style="margin:0 0 28px">${about}</p>
      <p style="margin:0 0 28px"><a href="${button.href}" style="display:inline-block;padding:13px 22px;border-radius:6px;background:#0c5a4a;color:#ffffff;font-weight:600;text-decoration:none">${button.words}</a></p>
      ${other ? html`<p style="margin:0 0 28px"><a href="${other.href}" style="color:#0c5a4a;font-weight:600">${other.words}</a></p>` : ''}
      <p style="margin:0;color:#555555;font-size:14px">${small}</p>
    </div>
  </body>
</html>`),
})

// For the whole site in one day. "account" is for links that verify an address, "reset" for those that set a new password, "automation" for what rules
// send to teammates, and "report" tells whoever runs the site that a website was reported.
export const MAILS_A_DAY = { account: 300, reset: 300, invite: 300, automation: 1000, report: 50 }

// Counts `many` emails of today. False if they don't all fit, and then nothing is counted.
export async function mayMail(kind: keyof typeof MAILS_A_DAY, many: number, db: Pick<PoolClient, 'query'> = pool): Promise<boolean> {
  const { rowCount } = await db.query(
    `insert into mail_use (kind, sent) select $1, $2::int where $2::int <= $3
     on conflict (day, kind) do update set sent = mail_use.sent + excluded.sent where mail_use.sent + excluded.sent <= $3`,
    [kind, many, MAILS_A_DAY[kind]],
  )
  return rowCount === 1
}
