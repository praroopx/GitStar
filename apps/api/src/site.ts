import { z } from 'zod'
import type { Blueprint } from './blueprint.ts'

export const sectionKinds = ['hero', 'cards', 'steps', 'prices', 'text', 'questions', 'form'] as const
export const siteStyles = ['calm', 'bold', 'classic'] as const

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((t) => t.isWellFormed() && !t.includes('\0'), 'Has characters that cannot be saved')
const filled = (max: number) => text(max).min(1)

// What the AI returns. Forms name record types, stages and fields; toSite turns those into ids.
export const DraftSite = z.strictObject({
  title: filled(80).describe('The business name'),
  colour: z.string().regex(/^#[0-9a-fA-F]{6}$/).describe('Main colour as #rrggbb'),
  style: z.enum(siteStyles),
  sections: z
    .array(
      z.strictObject({
        kind: z.enum(sectionKinds),
        heading: filled(120),
        text: text(1000),
        items: z.array(z.strictObject({ title: filled(120), text: text(500) })).max(12).describe('For cards, steps, prices and questions. Otherwise empty'),
        form: z
          .strictObject({
            recordType: z.string().describe('Exact name of a record type in the CRM'),
            stage: z.string().nullable().describe('Exact name of its first stage, or null if it has none'),
            fields: z.array(z.string()).min(1).max(12).describe('Exact names of the fields to ask for'),
            button: filled(40),
          })
          .nullable()
          .describe('Only for kind form, otherwise null'),
      }),
    )
    .min(1)
    .max(14),
})
export type DraftSite = z.infer<typeof DraftSite>

// Size limits and patterns are checked by us, after the answer. See draftFormat in blueprint.ts.
const { $schema: _, ...schema } = z.toJSONSchema(DraftSite)
export const siteFormat: object = JSON.parse(
  JSON.stringify(schema, (key, value) => (['minItems', 'maxItems', 'minLength', 'maxLength', 'pattern'].includes(key) ? undefined : value)),
)

export type SiteForm = { id: string; objectId: string; stageId: string | null; fieldIds: string[]; button: string }
export type SiteSection = {
  kind: (typeof sectionKinds)[number]
  heading: string
  text: string
  items: { title: string; text: string }[]
  form: SiteForm | null
}
export type Site = { title: string; colour: string; style: (typeof siteStyles)[number]; sections: SiteSection[] }

// A form that doesn't fit the CRM is an error here. checkBuild finds those earlier, while they can still be fixed.
export function toSite(draft: DraftSite, blueprint: Blueprint): Site {
  return {
    ...draft,
    sections: draft.sections.map(({ form, ...section }) => {
      if (section.kind !== 'form') return { ...section, form: null }
      const object = blueprint.objects.find((o) => o.name === form?.recordType)
      if (!form || !object) throw new Error(`The form "${section.heading}" has no record type`)
      const fieldIds = form.fields.map((name) => {
        const field = object.fields.find((f) => f.name === name)
        if (!field) throw new Error(`The form "${section.heading}" asks for an unknown field`)
        return field.id
      })
      return { ...section, form: { id: crypto.randomUUID(), objectId: object.id, stageId: object.stages[0]?.id ?? null, fieldIds, button: form.button } }
    }),
  }
}
