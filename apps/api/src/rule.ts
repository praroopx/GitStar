// What a rule is. On its own, so the web app can use it without the server's code.
import { z } from 'zod'
import type { Blueprint, Teammate } from './blueprint.ts'

const Trigger = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('created') }),
  z.strictObject({ type: z.literal('moved'), stageId: z.string() }),
  z.strictObject({ type: z.literal('quiet'), days: z.int().min(1).max(365), stageId: z.string().nullable() }),
])
const Action = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('assign'), fieldId: z.string(), userId: z.string() }),
  z.strictObject({ type: z.literal('email'), userId: z.string() }),
  // Whoever is in this person field of the lead
  z.strictObject({ type: z.literal('emailAssigned'), fieldId: z.string() }),
  z.strictObject({ type: z.literal('call'), url: z.string().max(2000) }),
])
export const Rule = z.strictObject({ objectId: z.string(), trigger: Trigger, action: Action })

export type Trigger = z.infer<typeof Trigger>
export type Action = z.infer<typeof Action>
export type Rule = z.infer<typeof Rule>
export type SavedRule = Rule & { id: string; enabled: boolean; problem?: string }
export type Run = { id: string; ruleId: string; recordId: string; name: string | null; status: 'waiting' | 'done' | 'skipped' | 'failed'; message: string | null; at: string }

// What keeps a rule from working in this CRM now, or undefined.
export function problemOf({ objectId, trigger, action }: Rule, { objects }: Blueprint, people: Teammate[]): string | undefined {
  const object = objects.find((o) => o.id === objectId)
  if (!object) return 'Choose a kind of lead.'
  if (trigger.type !== 'created' && trigger.stageId !== null && !object.stages.some((s) => s.id === trigger.stageId)) return 'Choose a stage.'
  if ('fieldId' in action && !object.fields.some((f) => f.id === action.fieldId && f.type === 'person')) return 'Choose who the lead belongs to.'
  if ('userId' in action && !people.some((p) => p.id === action.userId)) return 'This person is not on the team. Choose someone else.'
  if (action.type === 'call') {
    const url = URL.parse(action.url)
    if (url?.protocol !== 'https:' || url.username || url.password) return 'Enter a web address that starts with https://'
  }
}
