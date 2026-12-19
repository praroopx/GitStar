import { expect, test } from 'bun:test'
import { checkData, Draft, draftFormat, toBlueprint } from './blueprint.ts'

const draft = () => ({
  name: 'Coaching CRM',
  objects: [
    {
      name: 'Student',
      plural: 'Students',
      fields: [
        { name: 'Student name', type: 'text', options: [] as string[] },
        { name: 'Phone', type: 'phone', options: [] },
        { name: 'Monthly fee', type: 'money', options: [] },
        { name: 'Demo date', type: 'date', options: [] },
        { name: 'Class', type: 'choice', options: ['Class 9', 'Class 10'] },
        { name: 'Paid', type: 'checkbox', options: [] },
        { name: 'Email', type: 'email', options: [] },
      ],
      stages: ['Enquiry', 'Demo', 'Joined'],
      samples: [
        {
          stage: 'Demo' as string | null,
          values: [
            { field: 'Student name', value: 'Riya' },
            { field: 'Monthly fee', value: '₹2,500' },
            { field: 'Demo date', value: '2026-12-20' },
            { field: 'Class', value: 'Class 9' },
            { field: 'Paid', value: 'false' },
          ],
        },
      ],
    },
  ],
})

test('a good draft gets permanent ids and typed sample values', () => {
  const { name, blueprint, records } = toBlueprint(Draft.parse(draft()))
  const object = blueprint.objects[0]!
  const ids = [object.id, ...object.fields.map((f) => f.id), ...object.stages.map((s) => s.id)]
  expect(name).toBe('Coaching CRM')
  expect(new Set(ids).size).toBe(11)
  const id = (field: string) => object.fields.find((f) => f.name === field)!.id
  expect(records).toEqual([
    {
      objectId: object.id,
      stageId: object.stages[1]!.id,
      data: { [id('Student name')]: 'Riya', [id('Monthly fee')]: 2500, [id('Demo date')]: '2026-12-20', [id('Class')]: 'Class 9', [id('Paid')]: false },
    },
  ])
})

test('broken drafts are refused', () => {
  const refuse = (change: (d: ReturnType<typeof draft>) => void) => {
    const d = draft()
    change(d)
    expect(Draft.safeParse(d).success).toBe(false)
  }
  refuse((d) => (d.objects[0]!.fields[2]!.name = ' phone '))
  refuse((d) => (d.objects[0]!.fields[4]!.options = []))
  refuse((d) => (d.objects[0]!.fields[0]!.type = 'date'))
  refuse((d) => (d.objects[0]!.stages = ['Demo', 'demo']))
  refuse((d) => d.objects.push(...draft().objects))
  refuse((d) => (d.objects[0]!.fields[0]!.name = ' '))
  refuse((d) => (d.objects[0]!.fields[0]!.name = 'a\0b'))
  refuse((d) => (d.objects = []))
  refuse((d) => (d.objects[0]!.fields = Array.from({ length: 51 }, (_, i) => ({ name: `f${i}`, type: 'text', options: [] }))))
})

test('bad sample values are dropped, not saved', () => {
  const d = draft()
  d.objects[0]!.samples = [
    { stage: 'Nowhere', values: [{ field: 'Student name', value: 'Kabir' }, { field: 'Monthly fee', value: 'lots' }, { field: 'Shoe size', value: '9' }] },
    { stage: 'Demo', values: [{ field: 'Phone', value: '98765 43210' }] },
  ]
  const { blueprint, records } = toBlueprint(Draft.parse(d))
  const object = blueprint.objects[0]!
  expect(records).toEqual([{ objectId: object.id, stageId: object.stages[0]!.id, data: { [object.fields[0]!.id]: 'Kabir' } }])
})

test('record values are checked per field', () => {
  const object = toBlueprint(Draft.parse(draft())).blueprint.objects[0]!
  const [name, phone, fee, date, choice, paid, email] = object.fields.map((f) => f.id) as [string, string, string, string, string, string, string]

  expect(checkData(object, { [name]: ' Riya ', [fee]: 2500, [paid]: true, [phone]: '' }, [])).toEqual({ data: { [name]: 'Riya', [fee]: 2500, [paid]: true } })

  const bad = checkData(object, { [name]: '  ', [fee]: '2500', [date]: '2026-02-30', [choice]: 'Class 11', [paid]: 'yes', [email]: 'riya', [phone]: '9'.repeat(41), nope: 1 }, [])
  expect('errors' in bad && Object.keys(bad.errors).sort()).toEqual([name, fee, date, choice, paid, email, phone, 'nope'].sort())

  expect(checkData(object, {}, [])).toHaveProperty(['errors', name])
  expect(checkData(object, [], [])).toHaveProperty('errors')
  expect(checkData(object, { [name]: 'x'.repeat(2001) }, [])).toHaveProperty(['errors', name])
  expect(checkData(object, { [name]: 'a\0b' }, [])).toEqual({ data: { [name]: 'ab' } })
})

test('a partial change checks only what was sent, and null clears', () => {
  const object = toBlueprint(Draft.parse(draft())).blueprint.objects[0]!
  const [name, , fee] = object.fields.map((f) => f.id) as [string, string, string]
  expect(checkData(object, { [fee]: null }, [], true)).toEqual({ data: { [fee]: null } })
  expect(checkData(object, { [name]: null }, [], true)).toHaveProperty(['errors', name])
})

test('the format sent to the AI has no size limits', () => {
  expect(JSON.stringify(draftFormat)).not.toMatch(/minItems|maxItems|minLength|maxLength/)
  expect(JSON.stringify(draftFormat)).toContain('"additionalProperties":false')
})
