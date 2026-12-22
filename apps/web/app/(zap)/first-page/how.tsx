import type { ReactNode } from 'react'
import { kindClass } from '../kinds'
import { Awning, painted } from '../street/street'
import { Bands } from './bands'
import shared from './first-page.module.css'
import css from './how.module.css'

const [MONTHLY, CRASH, SCHOOL, WHOLE] = [0, 1, 2, -1].map(kindClass) as [string, string, string, string]

// A phrase the owner wrote, and the part it became. They share a colour, and Bands joins them.
const Said = ({ kind, to, children }: { kind: string; to: string; children: string }) => (
  <mark className={kind} data-to={to}>
    {children}
  </mark>
)
const Row = ({ kind, id, name, children }: { kind?: string; id?: string; name: string; children?: ReactNode }) => (
  <li id={id} className={kind}>
    {name}
    {children && <span>{children}</span>}
  </li>
)
const Stages = ({ names, from, kind }: { names: string[]; from: Record<string, string>; kind: string }) => (
  <ol role="list">
    {names.map((name) => (from[name] ? <Row key={name} name={name} id={from[name]} kind={kind} /> : <Row key={name} name={name} />))}
  </ol>
)

export const How = () => (
  <section className={`${shared.section} ${css.how}`} id="how">
    <div className={shared.wrap}>
      <div className={css.head}>
        <h2 className={painted}>What happens to each thing you write</h2>
        <p>An example: a coaching class describes itself, and each phrase turns into something it can use. The class and the people in it are made up.</p>
      </div>

      <div className={css.row}>
        <blockquote>
          Parents find us mostly on WhatsApp or from other parents. Someone asks about fees and timings, then one of our teachers calls them back the same day. We invite the child for{' '}
          <Said kind={MONTHLY} to="demo">
            one free demo class.
          </Said>{' '}
          After the demo the parent either joins, says they{' '}
          <Said kind={MONTHLY} to="thinking">
            will think about it,
          </Said>{' '}
          or says no. If they say they will think,{' '}
          <Said kind={MONTHLY} to="again">
            we call again after 3 days.
          </Said>{' '}
          Many leads are lost because nobody remembers to call back.
        </blockquote>
        <div className={css.part}>
          <h3>The stages a monthly student moves through</h3>
          <Stages
            kind={MONTHLY}
            from={{ 'Demo Scheduled': 'demo', 'Awaiting Decision': 'thinking', 'Follow Up': 'again' }}
            names={['New Lead', 'Demo Scheduled', 'Demo Completed', 'Awaiting Decision', 'Follow Up', 'Enrolled', 'Payment Pending', 'Active', 'Cancelled', 'Declined']}
          />
        </div>
        <Bands />
      </div>

      <div className={`${css.row} ${css.lists}`}>
        <blockquote>
          We get three types of leads:{' '}
          <Said kind={MONTHLY} to="monthly">
            regular monthly students,
          </Said>{' '}
          <Said kind={CRASH} to="crash">
            crash course students,
          </Said>{' '}
          and{' '}
          <Said kind={SCHOOL} to="school">
            schools that want our teachers to take weekend workshops.
          </Said>{' '}
          Schools are very different, because{' '}
          <Said kind={SCHOOL} to="principal">
            we talk to a principal,
          </Said>{' '}
          agree a date and a price,{' '}
          <Said kind={SCHOOL} to="invoice">
            and send an invoice.
          </Said>
        </blockquote>
        <div className={css.part}>
          <h3>A list for each kind, with its own stages</h3>
          <ul role="list" className={css.kinds}>
            <Row kind={MONTHLY} id="monthly" name="Monthly Students">
              10 stages
            </Row>
            <Row kind={CRASH} id="crash" name="Crash Course Students">
              10 stages
            </Row>
            <Row kind={SCHOOL} id="school" name="School Workshop Leads">
              9 stages
            </Row>
          </ul>
          <Stages
            kind={SCHOOL}
            from={{ 'Contacted Principal': 'principal', 'Invoice Sent': 'invoice' }}
            names={['New Lead', 'Contacted Principal', 'Proposal Sent', 'Negotiation', 'Follow Up', 'Signed', 'Invoice Sent', 'Workshop Completed', 'Lost']}
          />
        </div>
        <Bands />
      </div>

      <div className={css.row}>
        <blockquote>
          On the website I want parents to see what we teach, the batch size, fees, and to{' '}
          <Said kind={MONTHLY} to="book">
            book a free demo class.
          </Said>{' '}
          They should give their name, phone, the child’s class and which subject.{' '}
          <Said kind={SCHOOL} to="request">
            Schools should have their own small form.
          </Said>{' '}
          Timings are 4 pm to 8 pm, Monday to Saturday.{' '}
          <Said kind={WHOLE} to="reviews">
            I don’t want any fake reviews.
          </Said>
        </blockquote>
        <div className={css.front}>
          <Awning a="marigold" />
          <div className={css.part}>
            <h3>What is on the website</h3>
            <ul role="list">
              <Row name="What We Offer">subjects, fees, batch size</Row>
              <Row kind={MONTHLY} id="book" name="Book a Free Demo Class">
                goes to Monthly Students
              </Row>
              <Row name="Crash Course Interest">goes to Crash Course Students</Row>
              <Row kind={SCHOOL} id="request" name="School Workshop Request">
                goes to School Workshop Leads
              </Row>
              <Row kind={WHOLE} id="reviews" name="No reviews on the page">
                because you asked
              </Row>
            </ul>
          </div>
        </div>
        <Bands />
      </div>
    </div>
  </section>
)
