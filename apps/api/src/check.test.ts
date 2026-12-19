import { expect, test } from 'bun:test'
import coaching from '../test/coaching.json' with { type: 'json' }
import gym from '../test/gym.json' with { type: 'json' }
import { Draft } from './blueprint.ts'
import { checkBuild } from './check.ts'
import { DraftSite } from './site.ts'

const crm = () => Draft.parse(structuredClone(coaching.crm))
const site = () => DraftSite.parse(structuredClone(coaching.site))
const good = { crm: [], site: [] }

// The problems after one change to the real website.
function changed(change: (site: DraftSite) => void, description = coaching.description) {
  const s = site()
  change(s)
  return checkBuild(description, crm(), s).site
}
const form = (s: DraftSite) => s.sections[2]!.form!
// The problems when the website says this sentence.
const says = (text: string, description?: string) => changed((s) => (s.sections = [{ ...s.sections[0]!, text, items: [] }, s.sections[2]!]), description)
const sayInItem = (text: string, title = 'Anita') => changed((s) => s.sections.push({ kind: 'cards', heading: 'More', text: '', items: [{ title, text }], form: null }))

function flags(sentences: [string, string][], description?: string) {
  for (const [text, word] of sentences) {
    const found = says(text, description)
    expect({ text, found: found.length }).toEqual({ text, found: 1 })
    expect(found[0]).toContain(word)
  }
}
function accepts(sentences: string[], description?: string) {
  for (const text of sentences) expect({ text, found: says(text, description) }).toEqual({ text, found: [] })
}

// Read by hand: every number, time and price in it is in the description, and every form fits the CRM.
test('the real result has nothing wrong', () => {
  expect(checkBuild(coaching.description, coaching.crm, coaching.site)).toEqual(good)
})

test('never throws', () => {
  const strange = [undefined, null, 0, '', 'text', [], {}, NaN, { objects: null }, { objects: [null] }, { sections: [null] }, { sections: [{ items: 'x', form: 3 }] }, { name: 'x', objects: [{ fields: [{}] }] }]
  for (const a of strange) {
    for (const b of strange) {
      const found = checkBuild('We teach.', a, b)
      expect(found.crm.length).toBeGreaterThan(0)
      expect(found.site.length).toBeGreaterThan(0)
    }
    checkBuild(a as string, crm(), site())
  }
  for (const text of ['\ud800', '$& $1 (', '9'.repeat(900), ','.repeat(900), '1 '.repeat(450), 'a@'.repeat(400), 'one '.repeat(200)]) {
    expect(() => says(text)).not.toThrow()
    expect(() => says(text, text.repeat(10))).not.toThrow()
  }
})

test('the CRM must have the right shape, and the problem says where', () => {
  const broken = crm()
  broken.objects[0]!.fields[3]!.options = []
  expect(checkBuild(coaching.description, broken, site()).crm).toEqual(['In the CRM, objects "Monthly Student", fields "Child Class": A choice needs 1 to 30 different options'])
  const huge = { name: 'x', objects: Array.from({ length: 10 }, () => ({})) }
  expect(checkBuild('x', huge, site()).crm).toHaveLength(10)
})

test('the website must have the right shape, and is still checked when the CRM is broken', () => {
  const found = changed((s) => (s.sections[1]!.heading = 'x'.repeat(121)))
  expect(found).toHaveLength(1)
  expect(found[0]).toContain('In the website, sections "xxx')
  expect(found[0]!.length).toBeLessThan(300)
  const s = site()
  s.sections.shift()
  expect(checkBuild(coaching.description, null, s).site).toEqual([expect.stringContaining('hero')])
})

test('one hero, at the top', () => {
  expect(changed((s) => s.sections.shift())).toEqual([expect.stringContaining('Add a hero')])
  expect(changed((s) => s.sections.push(s.sections.shift()!))).toEqual([expect.stringContaining('Move')])
  expect(changed((s) => s.sections.push(s.sections[0]!))).toEqual([expect.stringContaining('2 hero sections')])
})

test('at least one form, and forms only where they belong', () => {
  expect(changed((s) => (s.sections = s.sections.filter((x) => x.kind !== 'form')))).toEqual([expect.stringContaining('no form')])
  expect(changed((s) => s.sections.splice(3, 2))).toEqual([])
  expect(changed((s) => (s.sections[3]!.form = null))).toEqual([expect.stringContaining('"Crash Course Interest"')])
  expect(changed((s) => (s.sections[1]!.form = form(s)))).toEqual([expect.stringContaining('"What We Offer"')])
})

test('lists need items, plain text does not', () => {
  for (const kind of ['cards', 'steps', 'prices', 'questions'] as const) {
    expect(changed((s) => (s.sections[1]!.kind = kind))).toEqual([expect.stringContaining('no items')])
    expect(changed((s) => Object.assign(s.sections[1]!, { kind, items: [{ title: 'Maths', text: '' }] }))).toEqual([])
  }
})

test('an unknown record type or field gets the closest real name', () => {
  expect(changed((s) => (form(s).recordType = 'Monthly Students'))).toEqual([expect.stringContaining('"Monthly Student"')])
  expect(changed((s) => (form(s).fields[4] = 'Subjects'))).toEqual([expect.stringContaining('closest is "Subject"')])
  expect(changed((s) => form(s).fields.push('Shoe size'))[0]).toContain('"Demo Outcome"')
  // Suggesting these would only cause the next problem.
  expect(changed((s) => form(s).fields.push('Teachers'))[0]).not.toContain('"Teacher"')
  expect(changed((s) => form(s).fields.push('Phone number'))[0]).not.toContain('"Phone"')
})

test('a form asks for the name, once, and never for a teammate', () => {
  expect(changed((s) => form(s).fields.shift())).toEqual([expect.stringContaining('must ask for "Lead Name"')])
  expect(changed((s) => form(s).fields.push('Subject', 'Subject'))).toEqual([expect.stringContaining('"Subject" more than once')])
  expect(changed((s) => form(s).fields.push('Teacher'))).toEqual([expect.stringContaining('"Teacher"')])
  expect(changed((s) => form(s).fields.push('Demo Outcome'))).toEqual([])
})

test('a form starts at the first stage', () => {
  expect(changed((s) => (form(s).stage = 'Active'))).toEqual([expect.stringContaining('"New Lead"')])
  expect(changed((s) => (form(s).stage = null))).toEqual([expect.stringContaining('"New Lead"')])
  const still = crm()
  still.objects[0]!.stages = []
  const s = site()
  expect(checkBuild(coaching.description, still, s).site).toEqual([expect.stringContaining('null')])
  form(s).stage = null
  expect(checkBuild(coaching.description, still, s)).toEqual(good)
})

test('a form asks how to reach the visitor, when the record type can hold it', () => {
  const school = (s: DraftSite) => s.sections[4]!.form!
  const without = (s: DraftSite, ...names: string[]) => (school(s).fields = school(s).fields.filter((f) => !names.includes(f)))
  expect(changed((s) => without(s, 'Phone', 'Email'))).toEqual([expect.stringContaining('"Phone" or "Email"')])
  expect(changed((s) => without(s, 'Phone'))).toEqual([])
  const noContact = crm()
  noContact.objects[2]!.fields = noContact.objects[2]!.fields.filter((f) => f.type !== 'phone' && f.type !== 'email')
  const s = site()
  without(s, 'Phone', 'Email')
  expect(checkBuild(coaching.description, noContact, s)).toEqual(good)
})

test('invented numbers, prices, percentages and years', () => {
  flags([
    ['Fees are ₹3,000 a month.', '3,000'],
    ['Over 500 students taught.', '500'],
    ['We have twenty-five teachers.', '25'],
    ['95% of our students pass.', '95%'],
    ['Get 12% off.', '12%'],
    ['Teaching since 1998.', '1998'],
    ['Fees are 2.5 lakh.', '250000'],
    ['We reply within 24 hours.', '24'],
    ['With 35 years of experience.', '35'],
    ['Hundreds of happy students.', 'Hundreds of'],
  ])
  expect(changed((s) => (s.sections[0]!.items[0]!.title = '30+'))).toEqual([expect.stringContaining('30')])
  expect(changed((s) => (s.sections[2]!.form!.button = 'Join 900 others'))).toEqual([expect.stringContaining('900')])
  expect(changed((s) => (s.title = 'Bright Steps 77'))).toEqual([expect.stringContaining('website title')])
})

test('the same fact in other words is not invented', () => {
  accepts([
    'Fees: ₹2500, Rs. 2,500, 2,500/-, INR 2500.00, 2.5k or two thousand five hundred.',
    'Four teachers, 4 teachers, batches of twelve.',
    'Class 8-10, Classes 8 to 10, Class 8th–10th, 8,9,10.',
    'Pay by the 5th. Open six days a week. Both subjects, two boards, three classes of lead.',
    'Serving Pune since 2016.',
    `${new Date().getFullYear() - 2016} years of teaching.`,
    'A free demo, ₹0 to pay.',
  ])
  accepts(['Classes 8, 9 and 10.', '9 batches of 60 minutes.'], 'Class VIII to X. Nine batches, each for one hour. Class 8 to 10.')
  accepts(['For Class 11 and 12.', 'Fees of ₹1,50,000.', 'Open 24/7.', 'Save 50%.'], 'For Class XI and XII. Fees 1.5 lakh. Open 24x7. Half price, fifty percent off.')
  accepts(['Five hundred and twenty students.', 'Hundreds of students.'], 'We have 520 students.')
})

test('times', () => {
  accepts(['4 pm to 8 pm', '4pm-8pm', '4–8 PM', '16:00 - 20:00', '4:00 p.m. to 8:00 p.m.', 'From 4 to 8'])
  flags([
    ['Open at 4 am.', '4 am'],
    ['Open until 9:30 pm.', '9:30 pm'],
    ['Open from 07:15.', '07:15'],
  ])
  accepts(['4 pm to 8 pm', 'Sunday 10 am to 1 pm'], 'Open 4 to 8. On Sunday 10-1 pm.')
  accepts(['12 pm'], 'We open at noon.')
  accepts(['Open 10:30 am to 7 pm'], 'We are open 10.30 to 7.')
})

test('numbers about the page itself', () => {
  accepts(['Join in 3 easy steps.', 'Step 7: visit us.', '6. Visit us.', 'Enter your 11 digit phone number.', '© 2031 Bright Steps', 'One-to-one help, all in one place.', 'Our three services.'])
  flags([
    ['We have 7 branches.', '7'],
    ['We run 11 courses.', '11'],
  ])
})

test('invented phone numbers, emails and web addresses', () => {
  flags([
    ['Call +91 98765 43210.', '98765 43210'],
    ['Write to info@brightsteps.in.', 'info@brightsteps.in'],
    ['See www.brightsteps.in today.', 'www.brightsteps.in'],
    ['See brightsteps.com/fees.', 'brightsteps.com'],
    ['Follow @brightsteps.', '@brightsteps'],
  ])
  const description = 'Call 9876543210 or write to Info@BrightSteps.in. See https://www.brightsteps.in/fees and instagram.com/brightsteps.'
  accepts(['Call +91 98765-43210.', 'Write to info@brightsteps.in.', 'See brightsteps.in.', 'Follow @brightsteps.', 'B.Com and M.Com coaching'], description)
  expect(says('Call 98765 43211.', description)).toHaveLength(1)
})

test('invented reviews, even when the description says it wants none', () => {
  flags([
    ['What our parents say', 'reviews'],
    ['Read our Google reviews.', 'reviews'],
    ['Testimonials', 'reviews'],
    ['The top-rated coaching in Pune.', 'reviews'],
  ])
  expect(sayInItem('“My son finally enjoys Maths and Science.”')).toEqual([expect.stringContaining('quote')])
  expect(sayInItem('"Great teachers, very kind people" - Anita, parent')).toEqual([expect.stringContaining('quote')])
  accepts(['We review progress every month.', 'Our teacher reviews each test.', 'No fake reviews here.', 'Our motto is "learn by doing every day".'])
  accepts(['Read our Google reviews.', '"They are kind and very patient" - Anita'], 'We have many reviews on Google. Anita wrote: they are kind and very patient.')
})

test('invented awards and guarantees', () => {
  flags([
    ['Our award-winning team.', 'award'],
    ['The #1 coaching in Pune.', 'award'],
    ['Good marks guaranteed!', 'guarantee'],
    ['Money-back promise.', 'guarantee'],
  ])
  accepts(['We do not guarantee marks.', 'Do you guarantee marks?', 'Your safety is our number one priority.', 'We reward hard work.'])
  accepts(['An award-winning team.', 'Money-back guarantee.'], 'We won an award. If you are not happy, we give a full guarantee.')
  flags([['Results guaranteed.', 'guarantee'], ['Award winning.', 'award']], "Please don't promise awards or a guarantee.")
})

test('the same number is recognised in ranges, as an ordinal and in Hindi digits', () => {
  accepts(['Class 5.'], 'Students of fifth standard.')
  accepts(['From ₹10,000 to ₹12,000.'], 'Fees are ten to twelve thousand.')
  accepts(['Between 2 and 3 lakh.', '₹2,00,000'], 'It costs 2-3 lakh.')
  accepts(['From ₹10,000 to ₹20,000.'], 'It costs 10000-20000 rupees.')
  accepts(['10% off, up to 15%.'], 'We give 10-15 percent off.')
  accepts(['₹2,500'], 'फीस २५०० रुपये')
  flags([['फीस ३००० रुपये', '3000']], 'फीस २५०० रुपये')
  flags([['Class 6.', '6']], 'Students of fifth standard.')
})

test('a promised reply time is a fact, other uses of one are not', () => {
  flags([
    ['We call you back within one hour.', 'one hour'],
    ['Get a reply in 1 minute.', '1 minute'],
  ])
  accepts(['One month costs less than you think.', 'One day your child will thank you.'])
  accepts(['We call you back within one hour.'], 'We call back in an hour.')
})

test('list numbers and counts belong to the page', () => {
  const steps = (titles: string[], heading = 'How it works') =>
    changed((s) => Object.assign(s.sections[1]!, { kind: 'steps', heading, text: '', items: titles.map((title) => ({ title, text: 'Come and see' })) }))
  expect(steps(['1. Ask', '02 Visit', '3) Join', '4', 'Step 5: Learn', '6 - Enjoy'])).toEqual([])
  expect(steps(['Yoga', 'Dance', 'Music'], 'Our three courses')).toEqual([])
  expect(steps(['Ask', '7 rooms'])).toEqual([expect.stringContaining('7')])
})

test('star ratings and praise from a person are reviews, with or without quote marks', () => {
  flags([
    ['★★★★★ Lovely place', 'reviews'],
    ['⭐⭐⭐⭐⭐', 'reviews'],
    ['Loved by parents: 4 out of 5', 'reviews'],
  ])
  expect(sayInItem('My son loves going to class')).toEqual([expect.stringContaining('reviews')])
  expect(sayInItem('She loves going to class', 'Riya’s mother')).toEqual([expect.stringContaining('reviews')])
  expect(sayInItem('Very kind teachers', 'Father of Arjun')).toEqual([expect.stringContaining('reviews')])
  expect(sayInItem('Yes, come and see', 'Can my son join late?')).toEqual([])
  expect(sayInItem('Every child is welcome', 'Kind teachers')).toEqual([])
  accepts(['Reach for the stars.', 'Tell us what you think.', 'Hear from us the same day.'])
})

test('words near a claim do not change who said it', () => {
  accepts(['We award certificates to every child.'])
  accepts(['Satisfaction guaranteed.'], 'If they are not happy we have a money back guarantee.')
  flags([['Not happy? Use our money-back promise.', 'guarantee']])
})

test('a longer name still finds the real field', () => {
  expect(changed((s) => (form(s).fields[2] = 'Phone Number'))[0]).toContain('closest is "Phone"')
})

test('a very long text is checked quickly', () => {
  const start = performance.now()
  for (const part of ['a1', '9', '1,', 'not ', '"', 'one ', '1 to ', 'a.', 'a@', 'what ', 'two hundred ']) {
    const s = site()
    for (const section of s.sections) {
      section.text = part.repeat(1000).slice(0, 1000).trim()
      section.items = Array.from({ length: 12 }, () => ({ title: 'x', text: part.repeat(500).slice(0, 500).trim() }))
    }
    checkBuild(part.repeat(10_000).slice(0, 10_000), crm(), s)
  }
  expect(performance.now() - start).toBeLessThan(2000)
})

test('a description in Hindi and English mixed is understood', () => {
  const facts = (text: string) => {
    const site = structuredClone(gym.site)
    site.sections[0]!.text = text
    return checkBuild(gym.description, gym.crm, site).site.filter((p) => p.includes('does not mention') || p.includes('reviews'))
  }
  // "Subah 5 se 10 aur shaam 4 se 10 ... Sunday band. Do trainer hai ... 3000 teen mahine ka"
  expect(facts('Open 5 am to 10 am and 4 pm to 10 pm.')).toEqual([])
  expect(facts('Open 6 days a week, with 2 trainers. ₹3,000 for 3 months.')).toEqual([])
  expect(facts('Open 6 am to 11 pm.')).toHaveLength(1)
  expect(facts('We have 8 trainers.')).toHaveLength(1)
  // "Jhoothe review mat daalna"
  expect(facts('Read what our members say.')).toHaveLength(1)
  expect(checkBuild(`${gym.description} Reviews mat daalna, testimonials nahi chahiye.`, gym.crm, { ...gym.site, sections: [...gym.site.sections, { kind: 'cards', heading: 'What our members say', text: '', items: [{ title: 'Ravi', text: 'Great gym' }], form: null }] }).site).not.toEqual([])
})

test('a form may not ask a visitor for a price that only the owner can decide', () => {
  const { site } = checkBuild(gym.description, gym.crm, gym.site)
  expect(site).toEqual(['The form "Corporate Bulk Membership Request" asks for "Custom Rate", which is a price. Visitors cannot know it. Remove it from the form.'])
  const budget = structuredClone(gym)
  budget.crm.objects[3]!.fields[5]!.name = 'Budget'
  budget.site.sections.at(-1)!.form!.fields[5] = 'Budget'
  expect(checkBuild(budget.description, budget.crm, budget.site).site).toEqual([])
})

test('two different forms may not fill the same kind of lead', () => {
  const shared = structuredClone(gym)
  const company = shared.site.sections.at(-1)!
  Object.assign(company.form!, { recordType: 'Trial Lead', stage: 'New Lead', fields: ['Name', 'Phone'] })
  // The right kind of lead exists, so the form has to change.
  expect(checkBuild(shared.description, shared.crm, shared.site)).toEqual({
    crm: [],
    site: ['The form "Corporate Bulk Membership Request" saves as Trial Lead, like the form "Free Trial Booking". Make it use the record type "Corporate Bulk Lead" and ask for its fields.'],
  })
  // It does not exist, so the CRM has to change first.
  shared.crm.objects = shared.crm.objects.filter((o) => o.name !== 'Corporate Bulk Lead')
  expect(checkBuild(shared.description, shared.crm, shared.site)).toEqual({
    crm: ['The forms "Free Trial Booking" and "Corporate Bulk Membership Request" both save as Trial Lead. Add a record type for "Corporate Bulk Membership Request", with its own stages and fields.'],
    site: [],
  })
  // The same request in two places on the page is fine.
  company.heading = 'Book your trial today'
  expect(checkBuild(shared.description, shared.crm, shared.site)).toEqual({ crm: [], site: [] })
})
