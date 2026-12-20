import type { Rule } from '../../../../../../api/src/rule'
import type { CrmObject, Teammate } from '../../../../../../api/src/blueprint'

export const days = (count: number) => `${count} ${count === 1 ? 'day' : 'days'}`

// A rule in words. `then` continues the sentence of `when`.
export function sentence({ trigger, action }: Pick<Rule, 'trigger' | 'action'>, object: CrmObject, people: Teammate[]): { when: string; then: string } {
  const stage = 'stageId' in trigger && object.stages.find((s) => s.id === trigger.stageId)?.name
  const person = 'userId' in action ? (people.find((p) => p.id === action.userId)?.name ?? 'someone who left') : ''
  const field = 'fieldId' in action ? (object.fields.find((f) => f.id === action.fieldId)?.name ?? 'person') : ''
  const when = {
    created: () => 'a new lead comes in',
    moved: () => `a lead moves to ${stage || 'a stage'}`,
    quiet: () => `nobody changed a lead${stage ? ` in ${stage}` : ''} for ${trigger.type === 'quiet' ? days(trigger.days) : ''}`,
  }[trigger.type]()
  const then = {
    assign: () => `give it to ${person}, as ${field}`,
    email: () => `email ${person}`,
    emailAssigned: () => `email the ${field} of the lead`,
    call: () => `send it to ${(action.type === 'call' && URL.parse(action.url)?.hostname) || 'a web address'}`,
  }[action.type]()
  return { when, then }
}
