import assert from 'node:assert/strict'
import { test } from 'node:test'
import coaching from '../../../../api/test/coaching.json'
import gym from '../../../../api/test/gym.json'
import { clock, duration, leftOverForOwner, progress, type Step } from './progress'
import { find, findAbout } from './words'

const words = (text: string, range?: { start: number; end: number }) => range && text.slice(range.start, range.end)

test('a phrase is found whatever its capitals, and never when it is not there', () => {
  const text = coaching.description
  assert.equal(words(text, find(text, 'Book a Free Demo Class')), 'book a free demo class')
  assert.equal(words(text, find(text, 'at 6,000 rupees.')), 'at 6,000 rupees')
  assert.equal(find(text, 'Preferred Batch'), undefined)
  assert.equal(find(text, 'at'), undefined)
  assert.equal(words('नमस्ते, फ्री ट्रायल चाहिए', find('नमस्ते, फ्री ट्रायल चाहिए', 'फ्री ट्रायल')), 'फ्री ट्रायल')
})

test('a kind of lead is joined to what the owner wrote about it', () => {
  const about = (text: string, name: string) => words(text, findAbout(text, name))
  assert.equal(about(coaching.description, 'Monthly Students'), 'monthly students')
  assert.equal(about(coaching.description, 'School Workshop Leads'), 'schools that want our teachers to take weekend workshops')
  assert.equal(about(gym.description, 'Trial Leads'), 'Pehle 3 din free trial dete hai')
  assert.equal(about(gym.description, 'Personal Training Leads'), 'Personal training alag hai')
  assert.equal(about(gym.description, 'Corporate Bulk Leads'), undefined)
  assert.equal(about(gym.description, 'Leads'), undefined)
})

// Copied from a real run of the API.
const wrong = 'The form "Book a Free Demo Class" asks for "Preferred Batch", which is not a field of Monthly Student.'
const run: [Step['kind'], string, Partial<Step>?][] = [
  ['doing', 'Reading your description and planning the CRM'],
  ['doing', 'Made 3 record types: Monthly Students, Crash Course Students, School Workshop Leads', { kinds: ['Monthly Students', 'Crash Course Students', 'School Workshop Leads'] }],
  ['doing', 'Writing the website'],
  ['waiting', 'The AI is busy. Trying again in 4 seconds'],
  [
    'doing',
    'Made a website with 5 sections and 3 forms: Book a Free Demo Class, Crash Course Interest, School Workshop Request',
    {
      forms: [
        { name: 'Book a Free Demo Class', kind: 'Monthly Students' },
        { name: 'Crash Course Interest', kind: 'Crash Course Students' },
        { name: 'School Workshop Request', kind: 'School Workshop Leads' },
      ],
    },
  ],
  ['found', wrong],
  ['doing', 'Fixing 1 problem in the website'],
  ['fixed', `Fixed: ${wrong}`],
]
const after = (n: number) => progress(run.slice(0, n).map(([kind, text, more]) => ({ kind, text, at: '2026-12-19T10:00:00Z', ...more })), coaching.description)

test('steps become what was made, what is happening, and the words it came from', () => {
  assert.deepEqual([after(0), after(1), after(2), after(4), after(5)].map((p) => p.stage), [0, 0, 1, 1, 2])
  assert.deepEqual(after(2).kinds.map((k) => k.name), ['Monthly Students', 'Crash Course Students', 'School Workshop Leads'])
  assert.equal(after(2).now.words, undefined)
  assert.equal(after(4).now.wait, 4)
  const fixing = after(7)
  assert.equal(fixing.now.title, 'Fixing 1 problem in the website')
  assert.equal(words(coaching.description, fixing.now.words), 'book a free demo class')
  assert.deepEqual([fixing.now.kind, fixing.now.made], [0, 'form-0'])
  assert.deepEqual(fixing.site?.forms.map((f) => f.state), ['Mistake found', undefined, undefined])
  assert.equal(after(8).site?.forms[0]?.state, 'Fixed')
  assert.equal(after(2).log[0]?.rest, '3 kinds of leads: Monthly Students, Crash Course Students, School Workshop Leads')
})

test('a problem is joined to the words the owner wrote, and each form to its kind of lead', () => {
  const missing: Step = { kind: 'found', text: 'The website has no crash course price.', quote: 'at 6,000 rupees', at: '' }
  const now = progress([...run.slice(0, 5).map(([kind, text, more]) => ({ kind, text, at: '', ...more })), missing], coaching.description)
  assert.equal(words(coaching.description, now.now.words), 'at 6,000 rupees')
  assert.deepEqual(now.site?.forms.map((f) => f.kind), [0, 1, 2])
  // A quote that is not in the description is never shown as the owner's words.
  const invented = progress([{ ...missing, quote: 'we have five star reviews' }], coaching.description)
  assert.equal(invented.now.words, undefined)
  // A fix can add a kind of lead.
  const more = progress([...run.slice(0, 2).map(([kind, text, m]) => ({ kind, text, at: '', ...m })), { kind: 'doing', text: 'Now there are 4 record types and 3 forms', at: '', kinds: ['A, B and C', 'D'] }], '')
  assert.deepEqual(more.kinds.map((k) => k.name), ['A, B and C', 'D'])
})

test('what is left over loses the instruction for the AI and keeps the words of the owner', () => {
  assert.deepEqual(leftOverForOwner('The website has no crash course price. Make it right: you wrote "at 6,000 rupees".', coaching.description), {
    text: 'The website has no crash course price.',
    quote: 'at 6,000 rupees',
  })
  assert.deepEqual(leftOverForOwner('The website says "Best in Pune". The description does not say this. Remove it.', ''), {
    text: 'The website says “Best in Pune”. The description does not say this.',
    quote: undefined,
  })
})

test('times', () => {
  assert.deepEqual([duration(4200), duration(64_000), clock(62_000), clock(-5)], ['4 s', '1 min 04 s', '1:02', '0:00'])
})
