import { expect, test } from 'bun:test'
import { shops } from '../../web/app/(zap)/first-page/shop-list.ts'
import { templates } from '../src/templates.ts'

test('the shops painted on the first page are the templates people get', () => {
  const real = templates.map(({ id, draft }) => ({ template: id, name: draft.name, kinds: draft.objects.map(({ plural, stages }) => ({ plural, stages })) }))
  const painted = shops.map(({ template, name, kinds }) => ({ template, name, kinds }))
  expect(JSON.parse(JSON.stringify(painted))).toEqual(real)
})
