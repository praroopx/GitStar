import assert from 'node:assert/strict'
import { test } from 'node:test'
import { comeBack } from './come-back'

test('goes back to an invite, or to the description with its text', () => {
  assert.deepEqual(comeBack('/join/aB_9-x'), { path: '/join/aB_9-x' })
  assert.deepEqual(comeBack('/new'), { path: '/new', about: '' })
  assert.deepEqual(comeBack('/new?start=ready'), { path: '/new?start=ready', about: '' })
  const about = 'सलून & spa, 100% + "home" visits?\nसोमवार #1'
  const path = `/new?about=${encodeURIComponent(about)}`
  assert.deepEqual(comeBack(path), { path, about })
  assert.deepEqual(comeBack('/new?about=a+gym&x=//evil.com'), { path: '/new?about=a%20gym', about: 'a gym' })
})

test('refuses every other address', () => {
  const others = ['', '/', '//evil.com', 'https://evil.com', 'javascript:alert(1)', '/new//evil.com', '/new@evil.com', '/newer', '/new?x=1', '/new#x']
  const odd = ['/new\n', ' /new', '/join/', '/join/a/b', '/join/..', '/join/a\n', '/\\evil.com', '/w/1', undefined, ['/new']]
  for (const next of [...others, ...odd]) assert.equal(comeBack(next), undefined)
})
