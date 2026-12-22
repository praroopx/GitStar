import { expect, spyOn } from 'bun:test'
import { app } from '../src/app.ts'
import type { Blueprint } from '../src/blueprint.ts'
import * as mail from '../src/mail.ts'

// Nothing is really sent. What would be, is in here.
export const post = spyOn(mail, 'sendMail').mockImplementation(async () => {})

// The newest email to this address, about this. Account emails leave after the answer, so that nobody can tell from the time if there was one.
export async function mailTo(address: string, about = ''): Promise<mail.Mail> {
  for (let tries = 0; tries < 400; tries++) {
    const found = post.mock.calls.findLast(([one]) => one.to === address && one.subject.includes(about))
    if (found) return found[0]
    await Bun.sleep(5)
  }
  throw new Error(`No email "${about}" to ${address}`)
}

export const linkIn = ({ text }: mail.Mail) => /https?:\/\/\S+/.exec(text)![0]

export const draft = {
  name: 'Coaching CRM',
  objects: [
    {
      name: 'Student',
      plural: 'Students',
      fields: [
        { name: 'Student name', type: 'text', options: [] },
        { name: 'Monthly fee', type: 'money', options: [] },
        { name: 'Phone', type: 'phone', options: [] },
        { name: 'Teacher', type: 'person', options: [] },
      ],
      stages: ['Enquiry', 'Demo', 'Joined'],
      samples: [
        { stage: 'Enquiry', values: [{ field: 'Student name', value: 'Riya' }] },
        { stage: 'Demo', values: [{ field: 'Student name', value: 'Kabir' }, { field: 'Monthly fee', value: '2500' }, { field: 'Teacher', value: 'Asha' }] },
      ],
    },
    { name: 'Class', plural: 'Classes', fields: [{ name: 'Class name', type: 'text', options: [] }], stages: [], samples: [] },
  ],
}

// A new signed-in person. Each has their own address, because sign-in is rate limited per address.
export async function person() {
  const key = crypto.randomUUID()
  const account = { name: `Person ${key.slice(0, 4)}`, email: `${key}@example.com`, password: 'correct horse battery' }
  const headers = { 'content-type': 'application/json', origin: process.env.BETTER_AUTH_URL!, 'x-forwarded-for': `2001:db8:${key.slice(0, 4)}:${key.slice(4, 8)}::1` }
  await app.request('/api/auth/sign-up/email', { method: 'POST', headers, body: JSON.stringify(account) })
  // Opening the link in the email signs them in.
  const opened = await app.request(linkIn(await mailTo(account.email)), { headers: { 'x-forwarded-for': headers['x-forwarded-for'] } })
  const cookie = opened.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ')
  const { user } = (await (await app.request('/api/auth/get-session', { headers: { cookie } })).json()) as { user: { id: string } }
  const call = async (method: string, path: string, body?: unknown) => {
    const response = await app.request(`/api/${path}`, {
      method,
      headers: { cookie, 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await response.text()
    return { status: response.status, body: text ? JSON.parse(text) : undefined }
  }
  return { id: user.id, name: account.name, email: account.email, cookie, call }
}
export type Person = Awaited<ReturnType<typeof person>>

export async function personWithCrm() {
  const owner = await person()
  const crm = crypto.randomUUID()
  expect((await owner.call('POST', 'crm', { id: crm, draft })).status).toBe(201)
  const { objects } = (await owner.call('GET', `crm/${crm}`)).body.blueprint as Blueprint
  const [students, classes] = objects as [Blueprint['objects'][0], Blueprint['objects'][0]]
  const [name, fee, phone, teacher] = students.fields.map((f) => f.id) as [string, string, string, string]
  const list = async () => (await owner.call('GET', `crm/${crm}/records?object=${students.id}`)).body as any[]
  return { ...owner, crm, students, classes, name: name, personName: owner.name, fee, phone, teacher, list }
}

export async function invite(owner: { call: Person['call']; crm: string }, role: string): Promise<string> {
  const made = await owner.call('POST', `crm/${owner.crm}/invites`, { role })
  expect(made.status).toBe(201)
  return made.body.token
}

// A new person who has joined with this role.
export async function teammate(owner: { call: Person['call']; crm: string }, role: string) {
  const token = await invite(owner, role)
  const someone = await person()
  expect((await someone.call('POST', `join/${token}`)).body).toEqual({ id: owner.crm })
  return someone
}
