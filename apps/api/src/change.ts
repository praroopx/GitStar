// What can be changed by typing. On its own, so the web app can use it without the server's code.
import { z } from 'zod'
// @ts-ignore: the web app reads this file for its types, and its settings don't allow the .ts ending. The types still arrive.
import { type Blueprint, type CrmObject, different, type Field, fieldTypes, name, shown } from './blueprint.ts'

const id = z.uuid().toLowerCase() // as Postgres writes them
const known = z.string() // the id of something the CRM has
const options = z.array(name).max(30)

export const Change = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('addField'), objectId: known, id, name, fieldType: z.enum(fieldTypes), options }),
  z.strictObject({ type: z.literal('renameField'), objectId: known, fieldId: known, name }),
  z.strictObject({ type: z.literal('removeField'), objectId: known, fieldId: known }),
  z.strictObject({ type: z.literal('addOptions'), objectId: known, fieldId: known, options: options.min(1) }),
  z.strictObject({ type: z.literal('addStage'), objectId: known, id, name, after: known.nullable() }),
  z.strictObject({ type: z.literal('renameStage'), objectId: known, stageId: known, name }),
  z.strictObject({ type: z.literal('moveStage'), objectId: known, stageId: known, after: known.nullable() }),
  z.strictObject({ type: z.literal('removeStage'), objectId: known, stageId: known, to: known }),
  z.strictObject({ type: z.literal('renameObject'), objectId: known, name, plural: name }),
  z.strictObject({
    type: z.literal('addObject'),
    object: z.strictObject({
      id,
      name,
      plural: name,
      fields: z.array(z.strictObject({ id, name, type: z.enum(fieldTypes), options })).max(50),
      stages: z.array(z.strictObject({ id, name })).max(12),
    }),
  }),
  z.strictObject({ type: z.literal('removeObject'), objectId: known }),
])
export type Change = z.infer<typeof Change>
export type Proposal = { base: number; changes: Change[]; lines: { text: string; note?: string }[]; leftOver: string[]; preview: Blueprint }
export type Version = { version: number; at: string; by: string | null; lines: string[]; restores: number | null }

// Makes the changes one after the other, in a copy. One that doesn't fit throws an Error with a sentence for people.
export function apply(blueprint: Blueprint, changes: Change[]): Blueprint {
  const next = structuredClone(blueprint)
  for (const change of changes) make(next, change)
  return next
}

function make(all: Blueprint, change: Change): void {
  if (change.type === 'addObject') return addObject(all, change.object)
  const object = objectOf(all, change.objectId)
  const { fields, stages, plural } = object
  const others = <T extends { id: string }>(list: T[], id: string) => list.filter((one) => one.id !== id)
  switch (change.type) {
    case 'addField': {
      free(shown(fields), change.name, `${plural} already has a field`)
      room(shown(fields), 50, 'A list can have 50 fields')
      const field = newField({ id: change.id, name: change.name, type: change.fieldType, options: change.options })
      const back = removedBefore(object, change)
      if (!back) {
        unused(all, [change.id])
        return void fields.push(field)
      }
      delete back.hidden
      back.options.push(...field.options.filter((option) => !has(back.options, option)))
      return void newField(back)
    }
    case 'renameField':
      free(others(shown(fields), change.fieldId), change.name, `${plural} already has a field`)
      return void (fieldOf(object, change.fieldId).name = change.name)
    case 'removeField': {
      const field = fieldOf(object, change.fieldId)
      if (field === fields[0]) throw new Error(`"${field.name}" is the name people know ${plural} by, so it has to stay.`)
      return void (field.hidden = true)
    }
    case 'addOptions': {
      const field = fieldOf(object, change.fieldId)
      if (field.type !== 'choice') throw new Error(`"${field.name}" is not a choice, so it has no options.`)
      field.options.push(...change.options)
      return void newField(field)
    }
    case 'addStage':
      free(stages, change.name, `${plural} already has a stage`)
      room(stages, 12, 'A list can have 12 stages')
      unused(all, [change.id])
      return put(object, { id: change.id, name: change.name }, change.after)
    case 'renameStage':
      free(others(stages, change.stageId), change.name, `${plural} already has a stage`)
      return void (stageOf(object, change.stageId).name = change.name)
    case 'moveStage': {
      const stage = stageOf(object, change.stageId)
      object.stages = others(stages, stage.id)
      return put(object, stage, change.after)
    }
    case 'removeStage': {
      const stage = stageOf(object, change.stageId)
      if (stages.length === 1) throw new Error(`${plural} needs at least one stage.`)
      object.stages = others(stages, stage.id)
      return void stageOf(object, change.to)
    }
    case 'renameObject':
      free(others(shown(all.objects), object.id), change.name, 'There is already a list of this name:')
      return void Object.assign(object, { name: change.name, plural: change.plural })
    case 'removeObject':
      if (shown(all.objects).length === 1) throw new Error('A CRM needs at least one list.')
      object.hidden = true
  }
}

function addObject(all: Blueprint, { id, name, plural, fields, stages }: CrmObject) {
  free(shown(all.objects), name, 'There is already a list of this name:')
  room(shown(all.objects), 10, 'A CRM can have 10 lists')
  if (fields[0]?.type !== 'text') throw new Error('The first field of a list must be text: the name people know it by.')
  if (![fields, stages].every((list) => different(list.map((one) => one.name)))) throw new Error(`Two fields or two stages of ${plural} have the same name.`)
  unused(all, [id, ...fields.map((f) => f.id), ...stages.map((s) => s.id)])
  all.objects.push({ id, name, plural, fields: fields.map(newField), stages })
}

// What `now` has and `target` doesn't is hidden, not gone, so that its data can still come back.
export function goBack(target: Blueprint, now: Blueprint): Blueprint {
  const hide = <T extends { id: string }>(then: T[], later: T[]) => later.filter(({ id }) => !then.some((one) => one.id === id)).map((one) => ({ ...one, hidden: true as const }))
  const objects = target.objects.map((object) => ({ ...object, fields: [...object.fields, ...hide(object.fields, now.objects.find((o) => o.id === object.id)?.fields ?? [])] }))
  return { objects: [...objects, ...hide(objects, now.objects)] }
}

// For the list a person approves, and for the history. `before` is the blueprint before this change.
export function describe(change: Change, before: Blueprint): string {
  if (change.type === 'addObject') {
    const { plural, fields, stages } = change.object
    return `Add a list ${plural}, with the ${some('field', names(fields))}${stages.length ? ` and the ${some('stage', names(stages))}` : ''}.`
  }
  const object = objectOf(before, change.objectId)
  const list = object.plural
  const stage = (id: string) => `"${stageOf(object, id).name}"`
  const field = (id: string) => `"${fieldOf(object, id).name}"`
  // Only when another list has a stage of the same name.
  const inList = (id: string) => (shown(before.objects).some((o) => o !== object && has(names(o.stages), stageOf(object, id).name)) ? ` in ${list}` : '')
  switch (change.type) {
    case 'addField': {
      const back = removedBefore(object, change)
      if (back) return `Bring back the field "${back.name}" in ${list}, with what was in it.`
      return `Add a field "${change.name}" to ${list}${change.fieldType === 'choice' ? `, with the ${some('option', change.options)}` : ''}.`
    }
    case 'renameField':
      return `Rename the field ${field(change.fieldId)} in ${list} to "${change.name}".`
    case 'removeField':
      return `Remove the field ${field(change.fieldId)} from ${list}.`
    case 'addOptions':
      return `Add the ${some('option', change.options)} to ${field(change.fieldId)} in ${list}.`
    case 'addStage':
      return `Add a stage "${change.name}" to ${list}, ${change.after === null ? 'at the start' : `after ${stage(change.after)}`}.`
    case 'renameStage':
      return `Rename the stage ${stage(change.stageId)}${inList(change.stageId)} to "${change.name}".`
    case 'moveStage':
      return `Move the stage ${stage(change.stageId)}${inList(change.stageId)} ${change.after === null ? 'to the start' : `after ${stage(change.after)}`}.`
    case 'removeStage':
      return `Remove the stage ${stage(change.stageId)} from ${list}.`
    case 'renameObject':
      return `Rename ${list} to ${change.plural}.`
    case 'removeObject':
      return `Remove the list ${list}.`
  }
}

export const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
const has = (all: string[], name: string) => all.some((one) => same(one, name))
const names = (all: { name: string }[]) => all.map((one) => one.name)
const some = (thing: string, all: string[]) => `${thing}${all.length === 1 ? '' : 's'} ${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ` : ''}${all.at(-1)}`

function find<T extends { id: string }>(all: T[], id: string, thing: string): T {
  const found = all.find((one) => one.id === id)
  if (!found) throw new Error(`This ${thing} is no longer there.`)
  return found
}
const objectOf = ({ objects }: Blueprint, id: string) => find(shown(objects), id, 'list')
const fieldOf = ({ fields }: CrmObject, id: string) => find(shown(fields), id, 'field')
const stageOf = ({ stages }: CrmObject, id: string) => find(stages, id, 'stage')
const removedBefore = ({ fields }: CrmObject, { name, fieldType }: Extract<Change, { type: 'addField' }>) =>
  fields.findLast((f) => f.hidden && f.type === fieldType && same(f.name, name))

function put(object: CrmObject, stage: { id: string; name: string }, after: string | null) {
  object.stages.splice(after === null ? 0 : object.stages.indexOf(stageOf(object, after)) + 1, 0, stage)
}

function newField(field: Field): Field {
  if (field.type !== 'choice') return { ...field, options: [] }
  if (!field.options.length || field.options.length > 30 || !different(field.options)) throw new Error('A choice needs 1 to 30 different options.')
  return field
}

function free(all: { name: string }[], name: string, taken: string) {
  if (has(names(all), name)) throw new Error(`${taken} "${name}".`)
}

function room(all: unknown[], most: number, limit: string) {
  if (all.length >= most) throw new Error(`${limit}. Remove one first.`)
}

// An id that is in use, also by something hidden, would mix up the data of two things.
function unused(all: Blueprint, ids: string[]) {
  const used = JSON.stringify(all)
  if (new Set(ids).size < ids.length || ids.some((id) => used.includes(id))) throw new Error('This change cannot be saved. Please type it again.')
}
