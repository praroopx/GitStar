import type { Blueprint } from '../../../../../../api/src/blueprint'
import type { Version } from '../../../../../../api/src/change'
import { moment } from '../../../format'

const unused = (all: { name: string }[], ideas: string[]) => ideas.find((idea) => !all.some(({ name }) => name.toLowerCase().includes(idea.toLowerCase())))

// Three sentences to start from, with the names this CRM really has. An idea it already has is not offered again.
export function examples({ objects }: Blueprint): string[] {
  const { plural, fields, stages } = objects[0]!
  const field = unused(fields, ['birthday', 'address', 'notes'])
  const stage = unused(stages, ['Waiting for an answer', 'Call again', 'On hold'])
  const list = unused(objects, ['Suppliers', 'Partners', 'Events'])
  return [
    field && `In ${plural}, add a field for ${field}`,
    stage && stages.length > 0 && `Add a stage ${stage} after ${stages[Math.min(1, stages.length - 1)]!.name}`,
    fields.length > 1 && `Remove the ${fields.at(-1)!.name} field`,
    list && `Add a list for ${list}`,
  ]
    .filter((text) => typeof text === 'string')
    .slice(0, 3)
}

// What a version did. People know the day of an older one, not its number.
export function story({ lines, restores }: Version, all: Version[]): string[] {
  const then = all.find((v) => v.version === restores)
  return then ? [`Went back to how it was on ${moment(then.at)}.`] : lines
}
