import { expect, test } from 'bun:test'
import { type Blueprint, Draft, toBlueprint, visible } from '../src/blueprint.ts'
import { apply, Change, describe } from '../src/change.ts'
import { draft } from './people.ts'

const { blueprint } = toBlueprint(Draft.parse(draft))
const [students, classes] = blueprint.objects as [Blueprint['objects'][0], Blueprint['objects'][0]]
const [enquiry, demo, joined] = students.stages.map((s) => s.id) as [string, string, string]
const [name, fee, phone] = students.fields.map((f) => f.id) as [string, string, string]
const objectId = students.id
const id = () => crypto.randomUUID()
const add = (name: string, fieldType: 'text' | 'choice' | 'money' = 'text', options: string[] = []): Change => ({ type: 'addField', objectId, id: id(), name, fieldType, options })
const after = (...changes: Change[]) => visible(apply(blueprint, changes)).objects
const fields = (...changes: Change[]) => after(...changes)[0]!.fields.map((f) => f.name)
const stages = (...changes: Change[]) => after(...changes)[0]!.stages.map((s) => s.name)
const why = (...changes: Change[]) => {
  try {
    apply(blueprint, changes)
  } catch (error) {
    return (error as Error).message
  }
}

test('fields are added, renamed and removed, and what was given stays as it was', () => {
  const before = structuredClone(blueprint)
  expect(fields(add('School name'))).toEqual(['Student name', 'Monthly fee', 'Phone', 'Teacher', 'School name'])
  expect(fields({ type: 'renameField', objectId, fieldId: fee, name: 'Fee' })).toEqual(['Student name', 'Fee', 'Phone', 'Teacher'])
  expect(fields({ type: 'removeField', objectId, fieldId: fee })).toEqual(['Student name', 'Phone', 'Teacher'])
  expect(blueprint).toEqual(before)
})

test('stages are added, renamed, moved and removed in the order asked for', () => {
  expect(stages({ type: 'addStage', objectId, id: id(), name: 'Waiting', after: demo })).toEqual(['Enquiry', 'Demo', 'Waiting', 'Joined'])
  expect(stages({ type: 'addStage', objectId, id: id(), name: 'New', after: null })).toEqual(['New', 'Enquiry', 'Demo', 'Joined'])
  expect(stages({ type: 'renameStage', objectId, stageId: demo, name: 'Trial class' })).toEqual(['Enquiry', 'Trial class', 'Joined'])
  expect(stages({ type: 'moveStage', objectId, stageId: enquiry, after: joined })).toEqual(['Demo', 'Joined', 'Enquiry'])
  expect(stages({ type: 'moveStage', objectId, stageId: joined, after: null })).toEqual(['Joined', 'Enquiry', 'Demo'])
  expect(stages({ type: 'removeStage', objectId, stageId: demo, to: enquiry })).toEqual(['Enquiry', 'Joined'])
})

test('options and lists change too, and later changes build on earlier ones', () => {
  const board = add('Board', 'choice', ['CBSE'])
  if (board.type !== 'addField') throw new Error()
  const more = after(board, { type: 'addOptions', objectId, fieldId: board.id, options: ['ICSE'] }, { type: 'renameObject', objectId, name: 'Pupil', plural: 'Pupils' })
  expect(more[0]!.fields.at(-1)).toEqual({ id: board.id, name: 'Board', type: 'choice', options: ['CBSE', 'ICSE'] })
  expect(more.map((o) => o.plural)).toEqual(['Pupils', 'Classes'])

  const school = { id: id(), name: 'School', plural: 'Schools', fields: [{ id: id(), name: 'School name', type: 'text' as const, options: [] }], stages: [] }
  expect(after({ type: 'addObject', object: school })).toEqual([students, classes, school])
  expect(after({ type: 'removeObject', objectId: classes.id })).toEqual([students])
})

test('a change that does not fit is refused with a sentence, and nothing half happens', () => {
  const many = (n: number) => Array.from({ length: n }, (_, i) => add(`Extra ${i}`))
  const manyStages = Array.from({ length: 10 }, (_, i): Change => ({ type: 'addStage', objectId, id: id(), name: `S${i}`, after: null }))
  const list = (n: number): Change => ({ type: 'addObject', object: { id: id(), name: `L${n}`, plural: `Ls${n}`, fields: [{ id: id(), name: 'Name', type: 'text', options: [] }], stages: [] } })
  const object = (list(1) as Extract<Change, { type: 'addObject' }>).object
  const refused: [Change[], string][] = [
    [[{ type: 'removeField', objectId, fieldId: id() }], 'This field is no longer there.'],
    [[{ type: 'removeField', objectId: id(), fieldId: fee }], 'This list is no longer there.'],
    [[{ type: 'removeField', objectId, fieldId: fee }, { type: 'renameField', objectId, fieldId: fee, name: 'Fee' }], 'This field is no longer there.'],
    [[{ type: 'removeObject', objectId }, add('X')], 'This list is no longer there.'],
    [[{ type: 'renameStage', objectId, stageId: id(), name: 'X' }], 'This stage is no longer there.'],
    [[{ type: 'addStage', objectId, id: id(), name: 'X', after: id() }], 'This stage is no longer there.'],
    [[{ type: 'moveStage', objectId, stageId: demo, after: demo }], 'This stage is no longer there.'],
    [[{ type: 'removeStage', objectId, stageId: demo, to: demo }], 'This stage is no longer there.'],
    [[add('phone')], 'Students already has a field "phone".'],
    [[{ type: 'renameField', objectId, fieldId: fee, name: 'PHONE' }], 'Students already has a field "PHONE".'],
    [[{ type: 'addStage', objectId, id: id(), name: 'demo', after: null }], 'Students already has a stage "demo".'],
    [[{ type: 'renameStage', objectId, stageId: demo, name: 'Joined' }], 'Students already has a stage "Joined".'],
    [[{ type: 'renameObject', objectId, name: 'class', plural: 'X' }], 'There is already a list of this name: "class".'],
    [[{ type: 'addObject', object: { ...object, name: 'Student' } }], 'There is already a list of this name: "Student".'],
    [[{ type: 'addOptions', objectId, fieldId: phone, options: ['a'] }], '"Phone" is not a choice, so it has no options.'],
    [[add('Board', 'choice')], 'A choice needs 1 to 30 different options.'],
    [[add('Board', 'choice', ['a', 'A'])], 'A choice needs 1 to 30 different options.'],
    [many(47), 'A list can have 50 fields. Remove one first.'],
    [manyStages, 'A list can have 12 stages. Remove one first.'],
    [Array.from({ length: 9 }, (_, i) => list(i)), 'A CRM can have 10 lists. Remove one first.'],
    [[{ type: 'removeField', objectId, fieldId: name }], '"Student name" is the name people know Students by, so it has to stay.'],
    [[{ type: 'removeStage', objectId, stageId: demo, to: joined }, { type: 'removeStage', objectId, stageId: enquiry, to: joined }, { type: 'removeStage', objectId, stageId: joined, to: joined }], 'Students needs at least one stage.'],
    [[{ type: 'removeObject', objectId }, { type: 'removeObject', objectId: classes.id }], 'A CRM needs at least one list.'],
    // Ids that are in use would mix up two things.
    [[{ ...add('X'), id: fee } as Change], 'This change cannot be saved. Please type it again.'],
    [[{ type: 'addObject', object: { ...object, id: classes.id } }], 'This change cannot be saved. Please type it again.'],
    [[{ type: 'addObject', object: { ...object, fields: [...object.fields, { ...object.fields[0]!, name: 'Two' }] } }], 'This change cannot be saved. Please type it again.'],
    [[{ type: 'addObject', object: { ...object, fields: [] } }], 'The first field of a list must be text: the name people know it by.'],
    [[{ type: 'addObject', object: { ...object, fields: [{ ...object.fields[0]!, type: 'date' }] } }], 'The first field of a list must be text: the name people know it by.'],
  ]
  for (const [changes, sentence] of refused) expect(why(...changes)).toBe(sentence)
  expect(why(...many(46))).toBeUndefined()
  expect(why({ type: 'renameField', objectId, fieldId: phone, name: 'phone' })).toBeUndefined()
})

test('a removed field comes back with its id when it is asked for again', () => {
  const back = apply(blueprint, [{ type: 'removeField', objectId, fieldId: fee }, add('monthly FEE', 'money')])
  expect(back).toEqual(blueprint)
  // Another type can't show what is in there.
  const other = add('Monthly fee', 'text')
  expect(after({ type: 'removeField', objectId, fieldId: fee }, other)[0]!.fields.at(-1)).toMatchObject({ id: (other as { id: string }).id, type: 'text' })

  const [board, again] = [add('Board', 'choice', ['CBSE', 'ICSE']), add('Board', 'choice', ['State', 'cbse'])] as [Extract<Change, { type: 'addField' }>, Change]
  const options = after(board, { type: 'removeField', objectId, fieldId: board.id }, again)[0]!.fields.at(-1)
  expect(options).toEqual({ id: board.id, name: 'Board', type: 'choice', options: ['CBSE', 'ICSE', 'State'] })
})

test('each change is one sentence that an owner understands', () => {
  const board = add('Board', 'choice', ['CBSE', 'ICSE', 'State']) as Extract<Change, { type: 'addField' }>
  const said = (change: Change, before: Change[] = []) => describe(change, apply(blueprint, before))
  expect(said(add('School name'))).toBe('Add a field "School name" to Students.')
  expect(said(board)).toBe('Add a field "Board" to Students, with the options CBSE, ICSE and State.')
  expect(said(add('Monthly fee', 'money'), [{ type: 'removeField', objectId, fieldId: fee }])).toBe('Bring back the field "Monthly fee" in Students, with what was in it.')
  expect(said({ type: 'renameField', objectId, fieldId: fee, name: 'Fee' })).toBe('Rename the field "Monthly fee" in Students to "Fee".')
  expect(said({ type: 'removeField', objectId, fieldId: fee })).toBe('Remove the field "Monthly fee" from Students.')
  expect(said({ type: 'addOptions', objectId, fieldId: board.id, options: ['IB'] }, [board])).toBe('Add the option IB to "Board" in Students.')
  expect(said({ type: 'addStage', objectId, id: id(), name: 'Waiting', after: demo })).toBe('Add a stage "Waiting" to Students, after "Demo".')
  expect(said({ type: 'addStage', objectId, id: id(), name: 'New', after: null })).toBe('Add a stage "New" to Students, at the start.')
  expect(said({ type: 'renameStage', objectId, stageId: demo, name: 'Trial class' })).toBe('Rename the stage "Demo" to "Trial class".')
  expect(said({ type: 'moveStage', objectId, stageId: enquiry, after: joined })).toBe('Move the stage "Enquiry" after "Joined".')
  expect(said({ type: 'moveStage', objectId, stageId: joined, after: null })).toBe('Move the stage "Joined" to the start.')
  expect(said({ type: 'removeStage', objectId, stageId: demo, to: enquiry })).toBe('Remove the stage "Demo" from Students.')
  expect(said({ type: 'renameObject', objectId, name: 'Pupil', plural: 'Pupils' })).toBe('Rename Students to Pupils.')
  expect(said({ type: 'removeObject', objectId })).toBe('Remove the list Students.')
  expect(said({ type: 'addObject', object: { ...classes, stages: students.stages } })).toBe('Add a list Classes, with the field Class name and the stages Enquiry, Demo and Joined.')
  // Two lists can have a stage of the same name.
  expect(said({ type: 'renameStage', objectId, stageId: demo, name: 'Trial' }, [{ type: 'addStage', objectId: classes.id, id: id(), name: 'Demo', after: null }])).toBe('Rename the stage "Demo" in Students to "Trial".')
})
