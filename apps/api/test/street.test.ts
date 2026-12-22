import { expect, test } from 'bun:test'
import { templates } from '../src/templates.ts'

// By path, because the type checker reads the web app with other settings.
const { shops } = await import(`${import.meta.dir}/../../web/app/(zap)/first-page/shop-list.ts`)

test('the shops on the first page are the templates people get', () => {
  const real = templates.map(({ id, draft, site }) => ({ template: id, name: site.title, kinds: draft.objects.map(({ plural, stages }) => ({ plural, stages })) }))
  expect(shops.map(({ template, name, kinds }: (typeof real)[number]) => ({ template, name, kinds }))).toEqual(real)
})
