import { z } from 'zod'

export const fieldTypes = ['text', 'number', 'money', 'date', 'choice', 'phone', 'email', 'checkbox', 'person'] as const

export type FieldType = (typeof fieldTypes)[number]
// Removing a field or a kind of lead only hides it. The records keep what was in it.
export type Field = { id: string; name: string; type: FieldType; options: string[]; hidden?: true }
export type CrmObject = { id: string; name: string; plural: string; fields: Field[]; stages: { id: string; name: string }[]; hidden?: true }
export type Blueprint = { objects: CrmObject[] }
export type Value = string | number | boolean
export type Data = Record<string, Value> // keyed by field id
export type CrmRecord = { id: string; stageId: string | null; data: Data }
export type Role = 'owner' | 'member' | 'viewer'
export type Teammate = { id: string; name: string }

export const shown = <T extends { hidden?: true }>(all: T[]) => all.filter((one) => !one.hidden)
// What people work with. Everything outside change.ts and changes.ts gets a blueprint that went through this.
export const visible = ({ objects }: Blueprint): Blueprint => ({ objects: shown(objects).map((o) => ({ ...o, fields: shown(o.fields) })) })

// A lead without what is in removed fields. The object comes from a visible blueprint.
export const visibleLead = ({ fields }: CrmObject, lead: CrmRecord): CrmRecord => ({
  ...lead,
  data: Object.fromEntries(Object.entries(lead.data).filter(([id]) => fields.some((f) => f.id === id))),
})

// Postgres can't store these characters inside JSON.
const storable = (text: string) => text.isWellFormed() && !text.includes('\0')
export const name = z.string().trim().min(1).max(60).refine(storable, 'Has characters that cannot be saved')
export const different = (names: string[]) => new Set(names.map((n) => n.toLowerCase())).size === names.length

// What the AI returns. It has names only; permanent ids are added by toBlueprint.
export const Draft = z.strictObject({
  name,
  objects: z
    .array(
      z.strictObject({
        name: name.describe('One of them, e.g. Student'),
        plural: name.describe('Many of them, e.g. Students'),
        fields: z
          .array(
            z
              .strictObject({ name, type: z.enum(fieldTypes), options: z.array(name).max(30).describe('Only for choice, otherwise empty') })
              .refine((f) => f.type !== 'choice' || (f.options.length > 0 && different(f.options)), 'A choice needs 1 to 30 different options'),
          )
          .min(1)
          .max(50)
          .refine((fields) => different(fields.map((f) => f.name)), 'Field names must be different')
          .refine((fields) => fields[0]?.type === 'text', 'The first field must be text: the name people know the record by'),
        stages: z
          .array(name)
          .max(12)
          .refine(different, 'Stage names must be different')
          .describe('Steps a record moves through, in order. Empty if it does not move.'),
        samples: z
          .array(
            z.strictObject({
              stage: z.string().nullable().describe('One of the stages, or null if there are none'),
              values: z.array(z.strictObject({ field: z.string(), value: z.string() })),
            }),
          )
          .max(10),
      }),
    )
    .min(1)
    .max(10)
    .refine((objects) => different(objects.map((o) => o.name)), 'Record type names must be different'),
})
export type Draft = z.infer<typeof Draft>

// What the AI is told. Gemini refuses formats with size limits and patterns, so those are only checked by us, after the answer.
// For "one of these" the AIs know the word anyOf, and Zod sometimes writes oneOf.
export function formatOf(check: z.ZodType): object {
  const { $schema: _, ...schema } = z.toJSONSchema(check)
  const text = JSON.stringify(schema, (key, value) => (['minItems', 'maxItems', 'minLength', 'maxLength', 'pattern'].includes(key) ? undefined : value))
  return JSON.parse(text.replaceAll('"oneOf":', '"anyOf":'))
}
export const draftFormat = formatOf(Draft)

// `at` is when it came in and was last changed. Without it, that is now.
export type NewRecord = { id?: string; objectId: string; stageId: string | null; data: Data; at?: Date }

export function toBlueprint(draft: Draft): { name: string; blueprint: Blueprint; records: NewRecord[] } {
  const records: NewRecord[] = []
  const objects = draft.objects.map(({ name, plural, fields, stages, samples }) => {
    const object: CrmObject = {
      id: crypto.randomUUID(),
      name,
      plural,
      fields: fields.map((f) => ({ id: crypto.randomUUID(), name: f.name, type: f.type, options: f.type === 'choice' ? f.options : [] })),
      stages: stages.map((stage) => ({ id: crypto.randomUUID(), name: stage })),
    }
    for (const sample of samples) {
      const data: Data = {}
      for (const field of object.fields) {
        const typed = sample.values.find((v) => v.field === field.name)?.value
        const { value } = typed === undefined ? {} : checkValue(field, fromText(field.type, typed), [])
        if (value !== undefined) data[field.id] = value
      }
      if (!(object.fields[0]!.id in data)) continue
      const stage = object.stages.find((s) => s.name === sample.stage) ?? object.stages[0]
      records.push({ objectId: object.id, stageId: stage?.id ?? null, data })
    }
    return object
  })
  return { name: draft.name, blueprint: { objects }, records }
}

// The AI writes every sample value as text.
function fromText(type: FieldType, text: string): unknown {
  if (type === 'checkbox') return text === 'true' ? true : text === 'false' ? false : text
  if (type !== 'number' && type !== 'money') return text
  const digits = text.replace(/[,\s₹$€£]/g, '')
  return digits === '' ? undefined : Number(digits)
}

// {} means empty. A person field holds the id of one of `people`.
function checkValue(field: Field, input: unknown, people: string[]): { value?: Value; error?: string } {
  if (input === undefined || input === null) return {}
  if (field.type === 'checkbox') return typeof input === 'boolean' ? { value: input } : { error: 'Choose yes or no' }
  if (field.type === 'number' || field.type === 'money') {
    if (input === '') return {}
    return typeof input === 'number' && Number.isFinite(input) ? { value: input } : { error: 'Enter a number' }
  }
  if (typeof input !== 'string') return { error: 'Enter text' }
  const value = input.toWellFormed().replaceAll('\0', '').trim()
  if (value === '') return {}
  if (field.type === 'choice' && !field.options.includes(value)) return { error: 'Choose one of the options' }
  if (field.type === 'person' && !people.includes(value)) return { error: 'Choose someone on the team' }
  if (field.type === 'date' && !isDate(value)) return { error: 'Enter a real date' }
  if (field.type === 'email' && (value.length > 254 || !/^\S+@\S+$/.test(value))) return { error: 'Enter an email address' }
  if (field.type === 'phone' && value.length > 40) return { error: 'Use 40 characters or fewer' }
  if (value.length > 2000) return { error: 'Use 2,000 characters or fewer' }
  return { value }
}

function isDate(text: string) {
  const date = new Date(`${text}T00:00:00Z`)
  return /^\d{4}-\d\d-\d\d$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text)
}

type Checked<T> = { data: T } | { errors: Record<string, string> }

// With `partial`, only the fields sent are checked, and null means "clear this field".
export function checkData(object: CrmObject, input: unknown, people: string[], partial: true): Checked<Record<string, Value | null>>
export function checkData(object: CrmObject, input: unknown, people: string[]): Checked<Data>
export function checkData(object: CrmObject, input: unknown, people: string[], partial = false): Checked<Record<string, Value | null>> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) return { errors: { '': 'Expected a list of values' } }
  const sent = new Map(Object.entries(input))
  const data: Record<string, Value | null> = {}
  const errors: Record<string, string> = {}
  object.fields.forEach((field, index) => {
    if (partial && !sent.has(field.id)) return
    const { value, error } = checkValue(field, sent.get(field.id), people)
    if (error) errors[field.id] = error
    else if (value !== undefined) data[field.id] = value
    else if (index === 0) errors[field.id] = `${field.name} is required`
    else if (partial) data[field.id] = null
  })
  for (const key of sent.keys()) if (!object.fields.some((f) => f.id === key)) errors[key] = 'This field does not exist'
  return Object.keys(errors).length ? { errors } : { data }
}
