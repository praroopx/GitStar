import { afterEach, expect, setSystemTime, test } from 'bun:test'
import { app } from '../src/app.ts'
import { type Blueprint, type CrmRecord, Draft, toBlueprint } from '../src/blueprint.ts'
import { checkBuild } from '../src/check.ts'
import { DraftSite, toSite } from '../src/site.ts'
import { templates } from '../src/templates.ts'
import { type Person, person, personWithCrm, teammate } from './people.ts'

// What each owner would have said. The check finds every number, price and claim on a website that is not in here.
const said: Record<string, string> = {
  coaching: 'Bright Steps in Kothrud, Pune. Since 2016. Maths and Science, Class 8, 9 and 10, CBSE and State Board. Batches of at most 12. 4 pm to 8 pm, Monday to Saturday. The demo class is free. We call again after 3 days. 2,500 rupees a month for one subject, 4,500 for both, paid by UPI before the 5th. Crash course for Class 10 in February and March, 6,000. Weekend workshops at schools.',
  salon: 'Salon in C-Scheme, Jaipur, 10 am to 8 pm, closed on Tuesday. Haircut 600, hair colour 2,800, facial 1,400, waxing 900, manicure and pedicure 1,100, bridal make-up 18,000 for the wedding day.',
  gym: 'Gym in Dharampeth, Nagpur. 5 am to 10 am and 5 pm to 10 pm, Sunday closed. First 3 days free. Dumbbells up to 40 kg. Ladies 7 am to 10 am. 1,400 for 1 month, 3,600 for 3 months, 12,000 for 12 months. Personal training 4,500 a month. With 12 months you can pause one month a year.',
  clinic: 'Physiotherapy in Gomti Nagar, Lucknow, 9 am to 1 pm and 5 pm to 8 pm, closed on Sunday. First visit 45 minutes, 700 rupees, next visits 500, at home 1,000 in Gomti Nagar and Indira Nagar. In an emergency call 112.',
  bakery: 'Bakery in Gariahat, Kolkata, since 2011, 8 am to 9 pm, every day. All eggless. 1 kg is for about 10 people. Nolen gur 1,100, chocolate 1,000, mango 1,000, vanilla and fruit 900. Order 2 days before, pay half. Boxes from 40 boxes.',
  repairs: 'Repairs in South Bengaluru, 9 am to 7 pm, Monday to Saturday. Visit 250. AC service 1,200, washing machine drum 2,650, fridge compressor 4,200, microwave door 950. Contracts with 2 checks a year, 1,500 a year for each machine.',
}

afterEach(() => void setSystemTime())

test('there are six, in this order, and each is a different shop', () => {
  expect(templates.map((t) => t.id)).toEqual(['coaching', 'salon', 'gym', 'clinic', 'bakery', 'repairs'])
  for (const part of [(t) => t.name, (t) => t.about, (t) => t.site.colour] as ((t: (typeof templates)[0]) => string)[]) expect(new Set(templates.map(part)).size).toBe(6)
  expect(new Set(templates.map((t) => t.site.style)).size).toBe(3)
})

test.each(templates)('$id passes the checks that a built one has to pass', ({ id, draft, site }) => {
  expect(Draft.parse(draft)).toEqual(draft)
  expect(DraftSite.parse(site)).toEqual(site)
  expect(checkBuild(said[id]!, draft, site)).toEqual({ crm: [], site: [] })
  expect(() => toSite(site, toBlueprint(draft).blueprint)).not.toThrow()
})

test.each(templates)('$id has leads all over its board, and every phone number is another one', ({ draft, site }) => {
  expect(site.sections.length).toBeWithin(5, 9)
  expect(draft.objects[0]!.samples.length).toBeWithin(8, 11)
  for (const { name, fields, stages, samples } of draft.objects) {
    for (const many of [fields, stages]) expect([name, many.length >= 5 && many.length <= 8]).toEqual([name, true])
    // A mistyped stage would quietly put a lead in the first one.
    for (const { stage } of samples) expect(stages).toContain(stage!)
    expect(new Set(samples.map((s) => s.stage)).size).toBeGreaterThanOrEqual(5)
    const phones = samples.map(({ values }) => values.find((v) => v.field === 'Phone')!.value)
    for (const phone of phones) expect(phone).toMatch(/^98\d{3} \d{5}$/)
    expect(new Set(phones).size).toBe(phones.length)
  }
})

const anyone = async (path: string) => (await (await app.request(`/api/${path}`)).json()) as any
const make = (who: Person, template: unknown, id: string = crypto.randomUUID()) => who.call('POST', 'crm/from-template', { id, template })
const leadsOf = async (who: Person, crm: string) => {
  const { objects } = (await who.call('GET', `crm/${crm}`)).body.blueprint as Blueprint
  return Promise.all(
    objects.map(async (object) => ({
      list: object.name,
      leads: ((await who.call('GET', `crm/${crm}/records?object=${object.id}`)).body as CrmRecord[]).map(({ stageId, data }) => ({
        stage: object.stages.find((s) => s.id === stageId)?.name,
        ...Object.fromEntries(object.fields.flatMap((f) => (f.id in data ? [[f.name, data[f.id]]] : []))),
      })),
    })),
  ) as Promise<{ list: string; leads: Record<string, unknown>[] }[]>
}

test('everyone can see what there is to start from', async () => {
  const all = await anyone('templates')
  expect(all).toHaveLength(6)
  expect(all[1]).toEqual({
    id: 'salon',
    name: 'Naya Look Salon',
    about: expect.any(String),
    kinds: [
      { plural: 'Appointments', stages: ['New Request', 'Confirmed', 'Visited', 'Rebook', 'No Show'] },
      { plural: 'Bridal Bookings', stages: ['New Enquiry', 'Trial Booked', 'Quote Sent', 'Advance Paid', 'Completed', 'Lost'] },
    ],
    forms: ['Book an appointment', 'Ask about your wedding'],
  })
})

test.each(templates)('a CRM made from $id has every lead, with dates around today, and its website', async ({ id: template, draft, site }) => {
  const owner = await person()
  const id = crypto.randomUUID()
  // One in the morning in India, when it is still yesterday in UTC
  setSystemTime(new Date(new Date().setUTCHours(19, 30, 0, 0)))
  expect(await make(owner, template, id)).toEqual({ status: 201, body: { id } })
  // Such as with a double click
  expect(await make(owner, template, id)).toEqual({ status: 200, body: { id } })
  expect((await owner.call('GET', 'crm')).body).toEqual([{ id, name: draft.name, logo: null, role: 'owner' }])

  const lists = await leadsOf(owner, id)
  const tomorrow = Date.parse(new Date(Date.now() + 86_400_000).toISOString().slice(0, 10)) // which has begun in India
  setSystemTime()
  for (const { name, samples } of draft.objects) {
    const { leads } = lists.find((l) => l.list === name)!
    expect(leads).toHaveLength(samples.length)
    for (const { stage, values } of samples) {
      const lead = leads.find((one) => one.Phone === values.find((v) => v.field === 'Phone')!.value)!
      expect(lead.stage).toBe(stage)
      // As people read it: 2500 for "2500", and how many days from today for a date.
      const read = (value: unknown) => (/^\d{4}-\d\d-\d\d$/.test(String(value)) ? String((Date.parse(String(value)) - tomorrow) / 86_400_000) : String(value))
      for (const { field, value } of values) if (value) expect([field, read(lead[field])]).toEqual([field, value.replace(/^\+/, '')])
    }
  }
  const own = (await owner.call('GET', `crm/${id}/site`)).body
  expect([own.site.title, own.published, Object.keys(own.forms).length]).toEqual([site.title, false, site.sections.filter((s) => s.form).length])
  expect((await owner.call('GET', `crm/${id}/versions`)).body[0].lines).toEqual([`Made from the template "${templates.find((t) => t.id === template)!.name}".`])
})

test('an owner saves a CRM as a template, without any lead, and it makes a new CRM', async () => {
  const owner = await person()
  const crm = crypto.randomUUID()
  await make(owner, 'salon', crm)
  const from = (await owner.call('GET', `crm/${crm}`)).body.blueprint as Blueprint
  // What was removed stays behind.
  await owner.call('POST', `crm/${crm}/changes`, { base: 1, changes: [{ type: 'removeField', objectId: from.objects[0]!.id, fieldId: from.objects[0]!.fields[5]!.id }] })
  await owner.call('PATCH', `crm/${crm}/site`, { published: true })
  const saved = await owner.call('POST', `crm/${crm}/template`, { name: ' My salons ' })
  expect(saved).toEqual({ status: 201, body: { id: expect.any(String) } })
  expect((await owner.call('GET', 'my-templates')).body).toEqual([
    { id: saved.body.id, name: 'My salons', about: expect.stringContaining('Naya Look'), kinds: (await anyone('templates'))[1].kinds, forms: ['Book an appointment', 'Ask about your wedding'] },
  ])

  // It stands on its own: the CRM can go on changing.
  await owner.call('PATCH', `crm/${crm}`, { name: 'Changed later' })
  const id = crypto.randomUUID()
  expect(await make(owner, saved.body.id, id)).toEqual({ status: 201, body: { id } })
  const { name, blueprint } = (await owner.call('GET', `crm/${id}`)).body as { name: string; blueprint: Blueprint }
  expect(name).toBe('My salons')
  const names = ({ objects }: Blueprint) => objects.map((o) => [o.name, o.plural, o.fields.map((f) => [f.name, f.type, f.options]), o.stages.map((s) => s.name)])
  const now = (await owner.call('GET', `crm/${crm}`)).body.blueprint as Blueprint
  expect(names(blueprint)).toEqual(names(now))
  expect(JSON.stringify(blueprint)).not.toContain('"Price"')
  expect((await leadsOf(owner, id)).flatMap((l) => l.leads)).toEqual([])

  // Nothing in it points at the first CRM, and its form brings leads into its own list.
  const [old, own] = [(await owner.call('GET', `crm/${crm}/site`)).body, (await owner.call('GET', `crm/${id}/site`)).body]
  const ids = (what: unknown) => JSON.stringify(what).match(/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/g)!
  const before = new Set(ids([from, now, old]))
  expect(ids([blueprint, own]).filter((one) => before.has(one))).toEqual([])
  expect([own.published, own.slug === old.slug]).toEqual([false, false])
  await owner.call('PATCH', `crm/${id}/site`, { published: true })
  const [form, fields] = Object.entries(own.forms)[0] as [string, { id: string; name: string }[]]
  const values = Object.fromEntries(fields.filter((f) => ['Name', 'Phone'].includes(f.name)).map((f) => [f.id, f.name === 'Name' ? 'Asha' : '98']))
  const sent = await app.request(`/api/site/${own.slug}/forms/${form}`, { method: 'POST', headers: { 'x-forwarded-for': '198.18.70.1' }, body: JSON.stringify({ values }) })
  expect(sent.status).toBe(201)
  expect((await leadsOf(owner, id))[0]!.leads).toEqual([{ stage: 'New Request', Name: 'Asha', Phone: '98' }])
  expect((await leadsOf(owner, crm))[0]!.leads).toHaveLength(10)
})

test('a template of your own is only yours', async () => {
  const owner = await personWithCrm()
  const { id } = (await owner.call('POST', `crm/${owner.crm}/template`, { name: 'Mine' })).body
  const other = await personWithCrm()
  expect((await make(other, id)).status).toBe(404)
  expect((await other.call('DELETE', `my-templates/${id}`)).status).toBe(404)
  expect((await other.call('GET', 'my-templates')).body).toEqual([])
  expect((await other.call('POST', `crm/${owner.crm}/template`, { name: 'Mine' })).status).toBe(404)
  for (const role of ['member', 'viewer']) expect((await (await teammate(owner, role)).call('POST', `crm/${owner.crm}/template`, { name: 'Mine' })).status).toBe(403)
  for (const [method, path] of [['GET', 'my-templates'], ['DELETE', `my-templates/${id}`], ['POST', 'crm/from-template'], ['POST', `crm/${owner.crm}/template`]] as const) {
    expect([path, (await app.request(`/api/${path}`, { method })).status]).toEqual([path, 401])
  }

  // One without a website
  expect((await owner.call('GET', 'my-templates')).body).toEqual([{ id, name: 'Mine', about: '', kinds: [{ plural: 'Students', stages: ['Enquiry', 'Demo', 'Joined'] }, { plural: 'Classes', stages: [] }], forms: [] }])
  const copy = await make(owner, id)
  expect(copy.status).toBe(201)
  expect((await owner.call('GET', `crm/${copy.body.id}/site`)).status).toBe(404)
  expect((await owner.call('DELETE', `my-templates/${id}`)).status).toBe(204)
  expect((await owner.call('DELETE', `my-templates/${id}`)).status).toBe(404)
  expect((await owner.call('GET', `crm/${copy.body.id}`)).status).toBe(200)
})

test('nonsense is refused, and so is a 21st template', async () => {
  const owner = await personWithCrm()
  for (const template of ['bank', '', crypto.randomUUID(), 'a\0']) expect([template, (await make(owner, template)).status]).toEqual([template, 404])
  for (const body of [null, {}, { id: 'x', template: 'gym' }, { id: crypto.randomUUID() }]) expect((await owner.call('POST', 'crm/from-template', body)).status).toBe(400)
  // Someone else's CRM can't be taken over by its id.
  expect((await make(await person(), 'gym', owner.crm)).status).toBe(409)
  for (const id of ['nope', '%00']) expect((await owner.call('DELETE', `my-templates/${id}`)).status).toBe(404)

  const save = (name: unknown) => owner.call('POST', `crm/${owner.crm}/template`, { name })
  for (const name of ['', ' ', 'x'.repeat(61), null]) expect((await save(name)).status).toBe(400)
  const many = await Promise.all(Array.from({ length: 22 }, (_, i) => save(`Number ${i}`)))
  expect(many.map((r) => r.status).sort()).toEqual([...Array(20).fill(201), 409, 409])
  expect((await owner.call('GET', 'my-templates')).body).toHaveLength(20)
})
