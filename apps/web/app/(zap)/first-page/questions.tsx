import { BRAND } from '../../brand'
import { painted } from '../street/street'
import shared from './first-page.module.css'
import css from './questions.module.css'

const cannot = {
  'Write to your customers': 'It can email you and your team when someone waits too long. The call, the email or the WhatsApp message to the customer is still yours.',
  'Take payments': 'You can note the fee and tick when it is paid. The money still comes to you by UPI or cash, as it does now.',
  'Use your own web address': `Your website gets a ${BRAND} link that you can share.`,
  'Change the website by typing': 'Typing changes the CRM, not the words on the website. For other words or prices, you build a new one from a changed description.',
  'Put photos on the website': 'The website is words, prices and forms for now.',
  'Work as a phone app': 'Open it in your phone’s browser. The website, the board and the forms all fit a small screen.',
}

const questions = {
  'I have never used a CRM. Is this for me?':
    'Yes. Think of it as the notebook where you write who asked, except that it sorts people by what has to happen next. It is made from your own description, so there is little to learn.',
  'What should I write?':
    'Who you are and where. What you sell and the price. What happens from the first question until someone pays. The different kinds of people who ask. Where you lose them. Half a page is enough to start with.',
  'How long does it take?': 'A few minutes. You can watch it work, and it says so when it has to wait.',
  'Can I change the CRM later?':
    'Yes, by typing what should change, such as “add a field for school name”. You see the list of changes first, and nothing changes until you approve it. You can undo it. What you remove is only hidden, so the leads and what you wrote about them stay.',
  'Will my website go online by itself?': 'No. At first only you and the people on your team can see it. It becomes public when you, the owner, publish it, and you can take it offline again.',
  'Do I need an account?': 'Not to look around a demo. To make your own you sign up with your name, email and a password, so that your leads stay yours.',
  'What does it cost?': `${BRAND} is free while it is being tested.`,
  'Can my staff use it too?': 'Yes. Invite them by email or with a link. You choose who can change leads and who can only look. They see each change at once, and can get an email when a lead needs them.',
  'What happens to what I write?':
    'Your description, and the changes you type, go to AI services that build from them and check the result. The leads you add later, with their names and phone numbers, are never sent to an AI.',
}

export const Questions = () => (
  <>
    <section className={`${shared.section} ${css.closed}`} id="not-yet">
      <div className={shared.wrap}>
        <h2 className={painted}>What it can’t do yet</h2>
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

    <section className={`${shared.section} ${css.questions}`} id="questions">
      <div className={shared.wrap}>
        <h2 className={painted}>Questions</h2>
        <div>
          {Object.entries(questions).map(([question, answer], i) => (
            <details key={question} open={i === 0}>
              <summary>
                {question}
                <svg width="20" height="20" viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M10 3v14M3 10h14" fill="none" stroke="currentColor" strokeWidth="2.5" />
                </svg>
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  </>
)
