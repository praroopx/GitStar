import type { ReactNode } from 'react'
import { BRAND } from '../../brand'
import { kindClass } from '../kinds'
import { Bands } from './bands'
import { Example } from './example'
import css from './first-page.module.css'
import { Writer } from './writer'

const [MONTHLY, CRASH, SCHOOL, WHOLE] = [0, 1, 2, -1].map(kindClass) as [string, string, string, string]

// A phrase the owner wrote, and the part it became. They share a colour, and Bands joins them.
const Said = ({ kind, to, children }: { kind: string; to?: string; children: string }) => (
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

const board: [stage: string, ...leads: [name: string, about: string, note: string][]][] = [
  ['New Lead', ['Ishaan Kulkarni', 'Class 9, Both', 'From the website'], ['Ananya Iyer', 'Class 10, Maths', 'Added by hand']],
  ['Demo Scheduled', ['Kabir Shaikh', 'Class 10, Both', 'Demo 21 Dec'], ['Tanvi Deshpande', 'Class 8, Maths', 'Demo 22 Dec']],
  ['Demo Completed', ['Rohit Kumar', 'Class 8, Maths', 'Demo 18 Dec']],
  ['Awaiting Decision', ['Dev Pawar', 'Class 10, Both', 'Demo 17 Dec']],
  ['Follow Up', ['Sneha Patel', 'Class 9, Science', 'Demo 16 Dec'], ['Nikhil Gaikwad', 'Class 8, Both', 'Demo 14 Dec']],
  ['Enrolled', ['Zoya Khan', 'Class 9, Both', '₹4,500']],
  ['Payment Pending', ['Omkar Bhosale', 'Class 10, Maths', 'Due 5 Dec']],
]

const cannot = {
  'Send WhatsApp messages or email': 'It shows you who is waiting. You make the call or send the message yourself.',
  'Take payments': 'You can note the fee and tick when it is paid. The money still comes to you by UPI or cash, as it does now.',
  'Change the CRM after it is made': 'You see everything before you keep it. If something is wrong, change your description and build again.',
  'Put photos on the website': 'The website is words, prices and forms for now.',
  'Work as a phone app': 'Open it in your phone’s browser. The website, the board and the forms all fit a small screen.',
}

const questions = {
  'I have never used a CRM. Is this for me?':
    'Yes. Think of it as the notebook where you write who asked, except that it sorts people by what has to happen next. It is made from your own description, so there is little to learn.',
  'What should I write?':
    'Who you are and where. What you sell and the price. What happens from the first question until someone pays. The different kinds of people who ask. Where you lose them. Half a page is enough to start with.',
  'How long does it take?': 'A few minutes. You can watch it work, and it says so when it has to wait.',
  'Will my website go online by itself?': 'No. At first only you and the people on your team can see it. It becomes public when you, the owner, publish it, and you can take it offline again.',
  'Do I need an account?': 'Yes, so that your leads stay yours. You sign up with your name, email and a password before it starts building.',
  'What does it cost?': `${BRAND} is free while it is being tested.`,
  'Can my staff use it too?': 'Yes. Send them an invite link. You choose who can change leads and who can only look.',
  'What happens to what I write?': 'Your description goes to AI services that build from it and check the result. The leads you add later, with their names and phone numbers, are never sent to an AI.',
}

const links = (
  <>
    <a href="#how">How it works</a>
    <a href="#not-yet">What it can’t do yet</a>
    <a href="#questions">Questions</a>
    <a href="/sign-in">Sign in</a>
  </>
)

export function FirstPage() {
  return (
    <div className={`${css.page} always-light`}>
      <a className={css.skip} href="#start">
        Skip to the start box
      </a>

      <div className={`${css.hero} ${css.mat}`}>
        <div className={css.wrap}>
          <header className={css.top}>
            <a className={css.wordmark} href="/">
              {BRAND}
            </a>
            <nav aria-label="Main">{links}</nav>
          </header>
          <div className={css.say}>
            <h1>Your words, built into a website and a CRM.</h1>
            <div>
              <p>
                Write how your business works, the way you would tell a new employee. In a few minutes you have a website that brings in leads, and a CRM: one place that shows who asked and who
                to call next.
              </p>
              {/* Plain HTML, so it also works before the page's script loads. */}
              <form className={css.start} action="/new">
                <label htmlFor="start">Start with one sentence</label>
                <div>
                  <input id="start" name="about" placeholder="We run a salon in Indiranagar and" autoComplete="off" maxLength={300} />
                  <button className={css.btn}>Start describing</button>
                </div>
              </form>
            </div>
          </div>
          <Example />
        </div>
      </div>

      <section className={css.section} id="how">
        <div className={css.wrap}>
          <div className={css.head}>
            <h2>What happens to each thing you write</h2>
            <p>An example: a coaching class describes itself, and each phrase turns into something it can use. The class and the people in it are made up.</p>
          </div>

          <div className={css.row}>
            <blockquote>
              We are Bright Steps Coaching in Kothrud, Pune. We teach Maths and Science to students of Class 8, 9 and 10, for CBSE and State Board. We started in 2016. There are{' '}
              <Said kind={WHOLE} to="teachers">
                4 teachers and batches are never more than 12 students.
              </Said>
            </blockquote>
            <div className={css.part}>
              <header className={css.blue}>
                <h3>Bright Steps Coaching</h3>
                <p>Maths &amp; Science coaching for Class 8–10 in Kothrud, Pune.</p>
              </header>
              <ul role="list">
                <Row kind={WHOLE} id="teachers" name="4 teachers. At most 12 students in a batch." />
                <Row name="Classes 4 pm–8 pm, Mon–Sat" />
              </ul>
            </div>
            <Bands />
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
              <header>
                <h3>The stages a monthly student moves through</h3>
              </header>
              <Stages
                kind={MONTHLY}
                from={{ 'Demo Scheduled': 'demo', 'Awaiting Decision': 'thinking', 'Follow Up': 'again' }}
                names={['New Lead', 'Demo Scheduled', 'Demo Completed', 'Awaiting Decision', 'Follow Up', 'Enrolled', 'Payment Pending', 'Active', 'Cancelled', 'Declined']}
              />
            </div>
            <Bands />
          </div>

          <div className={css.row}>
            <blockquote>
              Fees are 2,500 rupees a month for one subject and 4,500 for both. Parents pay by UPI before the 5th of each month.{' '}
              <Said kind={MONTHLY} to="remind">
                Some pay late and we have to remind them.
              </Said>{' '}
              We also run a crash course in February and March for Class 10 only,{' '}
              <Said kind={CRASH} to="crash-fee">
                at 6,000 rupees.
              </Said>
            </blockquote>
            <div className={css.part}>
              <header>
                <h3>Omkar Bhosale</h3>
                <p>Monthly Student, at Payment Pending</p>
              </header>
              <ul role="list">
                <Row name="Monthly Fee">₹2,500</Row>
                <Row name="Payment Due Date">5 Dec 2026</Row>
                <Row kind={MONTHLY} id="remind" name="Reminder Sent">
                  <svg className={css.tick} viewBox="0 0 18 18" role="img" aria-label="Yes">
                    <path d="M4 9.5l3.2 3.2L14 5.5" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </Row>
              </ul>
              <header>
                <h3>Pooja Rao</h3>
                <p>Crash Course Student, at Enrolled</p>
              </header>
              <ul role="list">
                <Row kind={CRASH} id="crash-fee" name="Course Fee">
                  ₹6,000
                </Row>
              </ul>
            </div>
            <Bands />
          </div>

          <div className={css.row}>
            <blockquote>
              We get three types of leads: <Said kind={MONTHLY}>regular monthly students,</Said> <Said kind={CRASH}>crash course students,</Said> and{' '}
              <Said kind={SCHOOL}>schools that want our teachers to take weekend workshops.</Said> Schools are very different, because{' '}
              <Said kind={SCHOOL} to="principal">
                we talk to a principal,
              </Said>{' '}
              agree a date and a price,{' '}
              <Said kind={SCHOOL} to="invoice">
                and send an invoice.
              </Said>
            </blockquote>
            <div className={css.part}>
              <header>
                <h3>A separate list for schools, with its own stages</h3>
              </header>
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
            <div className={css.part}>
              <header>
                <h3>The rest of the website</h3>
              </header>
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
            <Bands />
          </div>
        </div>
      </section>

      <section className={`${css.section} ${css.paper}`}>
        <div className={css.wrap}>
          <h2 className={css.short}>A parent fills in the form. The lead is already in the right list.</h2>
          <div className={css.made}>
            <div className={css.about}>
              <h3>The website</h3>
              <p>One page with what you do, what it costs and a form for each kind of lead. It works on a phone.</p>
              <p>It stays private until you publish it. Try it:</p>
              <label className={css.publish}>
                <input type="checkbox" role="switch" aria-controls="site-state" />
                Publish the website
              </label>
            </div>
            <div className={css.website}>
              <p className={css.state} id="site-state" role="status">
                <span>Not published. Only you and your team can see it.</span>
                <span>Published. Anyone with the link can open it.</span>
              </p>
              <div role="img" aria-label="The website made for Bright Steps Coaching: what it teaches, the fees, and a form to book a free demo class, filled in for Ishaan Kulkarni">
                <div className={css.front}>
                  <div>
                    <strong>Bright Steps Coaching</strong>
                    <span>Maths &amp; Science coaching for Class 8–10 in Kothrud, Pune.</span>
                  </div>
                  <ul>
                    <li>At most 12 students in a batch</li>
                    <li>4 teachers</li>
                    <li>4 pm–8 pm, Mon–Sat</li>
                  </ul>
                </div>
                <div className={css.rest}>
                  <div className={`${css.booking} ${MONTHLY}`} data-to="new-lead">
                    <b>Book a Free Demo Class</b>
                    <div>
                      {['Name/Ishaan Kulkarni', 'Phone/98765 43210', 'Child Class/Class 9', 'Subject/Both'].map((field) => (
                        <span key={field}>
                          {field.split('/')[0]}
                          <i>{field.split('/')[1]}</i>
                        </span>
                      ))}
                    </div>
                    <span className={css.btn}>Book Demo</span>
                  </div>
                  <div className={css.fees}>
                    <b>What We Offer</b>
                    <ul>
                      <li>
                        One subject <span>₹2,500 a month</span>
                      </li>
                      <li>
                        Maths and Science <span>₹4,500 a month</span>
                      </li>
                      <li>
                        Crash course, Class 10, Feb–Mar <span>₹6,000</span>
                      </li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
            <div className={`${css.board} ${MONTHLY}`} tabIndex={0} role="region" aria-label="Part of the Monthly Students board">
              {board.map(([stage, ...leads], i) => (
                <section key={stage}>
                  <h4 id={i === 0 ? 'new-lead' : undefined}>
                    {stage} <span>{leads.length}</span>
                  </h4>
                  <ul role="list">
                    {leads.map(([name, about, note]) => (
                      <li key={name}>
                        <b>{name}</b>
                        <span>{about}</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className={css.about}>
              <h3>The CRM</h3>
              <p>Each column is a stage, made from how you said you work. Move a lead along as things happen. Everyone in Follow Up is waiting for a call.</p>
            </div>
            <Bands />
          </div>
        </div>
      </section>

      <section className={css.section}>
        <div className={css.wrap}>
          <div className={css.head}>
            <h2>It checks its own work and tells you what it found</h2>
            <p>Before you get the result, it compares the website and the CRM with your description, and fixes what it can. You can watch every step.</p>
          </div>
          <div className={css.checks}>
            <blockquote className={CRASH} data-to="found-fee">
              “We also run a crash course in February and March for Class 10 only, at 6,000 rupees.”
            </blockquote>
            <div className={CRASH} id="found-fee" data-to="fixed-fee">
              <h3>Found a mistake</h3>
              <p>The website did not show the fee for the crash course.</p>
            </div>
            <div className={CRASH} id="fixed-fee">
              <h3>Fixed</h3>
              <p className={css.pair}>
                Crash course, Class 10 <b>₹6,000</b>
              </p>
            </div>

            <p className={css.nothing}>Nothing you wrote says this.</p>
            <div>
              <h3>Found a mistake</h3>
              <p>The website said “Best results in Pune”. You never wrote that.</p>
            </div>
            <div>
              <h3>Fixed</h3>
              <p>
                <s>Best results in Pune</s> is gone.
              </p>
            </div>

            <blockquote className={MONTHLY} data-to="cannot-remind">
              “Some pay late and we have to remind them.”
            </blockquote>
            <div className={MONTHLY} id="cannot-remind" data-to="tick-remind">
              <h3>Can’t do</h3>
              <p>It can’t send messages, so it can’t remind parents for you.</p>
            </div>
            <div className={MONTHLY} id="tick-remind">
              <h3>What you get</h3>
              <p>A “Reminder Sent” box to tick when you have done it.</p>
            </div>
            <Bands />
          </div>
          <p className={css.honest}>It catches a lot, but not everything. Read your website once yourself before you publish it.</p>
        </div>
      </section>

      <section className={`${css.section} ${css.notYet}`} id="not-yet">
        <div className={css.wrap}>
          <h2>What it can’t do yet</h2>
          <dl>
            {Object.entries(cannot).map(([what, instead]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>{instead}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <section className={`${css.section} ${css.paper}`} id="questions">
        <div className={`${css.wrap} ${css.questions}`}>
          <h2>Questions</h2>
          <div>
            {Object.entries(questions).map(([question, answer], i) => (
              <details key={question} open={i === 0}>
                <summary>
                  {question}
                  <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                    <path d="M10 3v14M3 10h14" fill="none" stroke="currentColor" strokeWidth="2" />
                  </svg>
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <div className={css.mat}>
        <section className={`${css.wrap} ${css.section}`}>
          <Writer />
        </section>
        <footer className={`${css.wrap} ${css.foot}`}>
          <span className={css.wordmark}>{BRAND}</span>
          <nav aria-label="End of page">{links}</nav>
        </footer>
      </div>
    </div>
  )
}
