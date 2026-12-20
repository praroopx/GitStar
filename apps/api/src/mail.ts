import { createTransport } from 'nodemailer'

export type Mail = { to: string; subject: string; text: string }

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
