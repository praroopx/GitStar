import { createTransport } from 'nodemailer'

export type Mail = { to: string; subject: string; text: string; html?: string }

// Without settings, emails go to Mailpit from docker-compose.yml, which shows them and sends nothing.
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
