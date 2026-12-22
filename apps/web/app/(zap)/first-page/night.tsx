import { Awning, opening, painted, Shutter } from '../street/street'
import page from './first-page.module.css'
import css from './night.module.css'

// Written the way the Automations page writes them, and only what rule.ts allows. An empty one is a dark window.
const windows = [
  { at: '10:42 pm', list: 'Monthly Students', when: 'a new lead comes in', then: 'give it to Neha Joshi, as Teacher', lead: 'Ishaan Kulkarni', did: 'Given to Neha Joshi' },
  {},
  { at: '10:42 pm', list: 'Monthly Students', when: 'a new lead comes in', then: 'email the Teacher of the lead', lead: 'Ishaan Kulkarni', did: 'Emailed Neha Joshi' },
  {},
  { at: '11:20 pm', list: 'School Workshop Leads', when: 'a new lead comes in', then: 'send it to accounts.example.com', lead: 'Sahyadri School', did: 'Sent to accounts.example.com' },
  { at: '6:15 am', list: 'Monthly Students', when: 'nobody changed a lead in Follow Up for 3 days', then: 'email Amit Sharma', lead: 'Sneha Patel', did: 'Emailed Amit Sharma' },
  {},
]

export const Night = () => (
  <section id="night" className={`${css.night} dark`}>
    <div className={page.wrap}>
      <div className={css.head}>
        <h2>After closing time, the rules keep working</h2>
        <p>A rule is a sentence you fill in once. In the morning you can read what each one did. The emails go to your team, never to your customers.</p>
      </div>
      <ul role="list" className={css.windows}>
        {windows.map(({ at, list, when, then, lead, did }, i) =>
          at ? (
            <li key={i}>
              <p>
                {list}: when {when}, <strong>{then}</strong>.
              </p>
              <p className={css.did}>
                <time className={painted}>{at}</time>
                <span>
                  {lead}
                  <b>{did}</b>
                </span>
              </p>
            </li>
          ) : (
            <li key={i} aria-hidden="true" />
          ),
        )}
      </ul>
    </div>
    <div className={css.closed} aria-hidden="true">
      {(['green', 'white', 'mint'] as const).map((colour) => (
        <div key={colour}>
          <Awning a={colour} b={colour === 'white' ? 'green' : 'white'} />
          <div className={opening}>
            <Shutter name={colour === 'white' ? 'Closed' : undefined} />
          </div>
        </div>
      ))}
    </div>
  </section>
)
