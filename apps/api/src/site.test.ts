import { expect, test } from 'bun:test'
import coaching from '../test/coaching.json' with { type: 'json' }
import { Draft, formatOf, toBlueprint } from './blueprint.ts'
import { DraftSite, toSite } from './site.ts'

const { blueprint } = toBlueprint(Draft.parse(coaching.crm))
const draft = () => DraftSite.parse(structuredClone(coaching.site))

test('form names become the ids of this CRM, starting at the first stage', () => {
  const site = toSite(draft(), blueprint)
  const forms = site.sections.filter((s) => s.kind === 'form')
  expect(forms).toHaveLength(3)
  for (const { form } of forms) {
    const object = blueprint.objects.find((o) => o.id === form!.objectId)!
    expect(form!.stageId).toBe(object.stages[0]!.id)
    for (const id of form!.fieldIds) expect(object.fields.some((f) => f.id === id)).toBe(true)
  }
  expect(new Set(forms.map((s) => s.form!.id)).size).toBe(3)
})

test('a form that does not fit the CRM is refused', () => {
  const unknownField = draft()
  unknownField.sections.find((s) => s.form)!.form!.fields.push('Shoe size')
  expect(() => toSite(unknownField, blueprint)).toThrow('unknown field')
  const unknownType = draft()
  unknownType.sections.find((s) => s.form)!.form!.recordType = 'Spaceship'
  expect(() => toSite(unknownType, blueprint)).toThrow('no record type')
})

test('only plain colours and known styles get through', () => {
  for (const colour of ['red', '#fff', '#12345g', 'url(https://x)', '#123456;background:red']) expect(DraftSite.safeParse({ ...draft(), colour }).success).toBe(false)
  expect(DraftSite.safeParse({ ...draft(), style: 'hacked' }).success).toBe(false)
  expect(JSON.stringify(formatOf(DraftSite))).not.toMatch(/maxLength|maxItems|pattern/)
})
