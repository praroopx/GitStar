import type { Metadata } from 'next'
import { connection } from 'next/server'
import type { ReactNode } from 'react'
import { BRAND } from '../../brand'
import { Shop } from '../frame'
import css from './privacy.module.css'

export const metadata: Metadata = { title: `Privacy, ${BRAND}`, description: `What ${BRAND} keeps about you, who can see it, what goes to an AI, and how to have it deleted.` }

// Every sentence here must be true of the code. Change what is kept or sent, and change it here too.
export default async function Privacy() {
  // The address is a setting of the server, so it can't be fixed when the pages are built.
  await connection()
  const contact = process.env.CONTACT_EMAIL
  return (
    <Shop title="What we keep, and who can see it">
      <div className={css.sheet}>
        <Part title="What is stored">
          <dl>
            <Row name="Your account">Your name and email address. Your password, scrambled so that nobody can read it. For each sign-in, your internet address and which browser it was.</Row>
            <Row name="Your CRMs">The descriptions you wrote, the CRM and website made from them, each change you approved, your logo, your rules, and who you invited.</Row>
            <Row name="Your leads">What you and your team write down, what people send through your website’s forms, and who changed a lead when.</Row>
            <Row name="Error log">When something goes wrong, the server notes what it was doing and for which internet address. New notes push out old ones.</Row>
            <Row name="Reports">When someone reports a website: what they wrote, and their email address if they left one.</Row>
          </dl>
          <p>
            All of it is on one server. Whoever runs this {BRAND} chose where that server stands. An email service delivers the emails we send, such as invites.
          </p>
        </Part>

        <Part title="What goes to an AI">
          <div className={css.ai}>
            <section>
              <h3>Goes to an AI</h3>
              <ul role="list">
                <li>The description of your business</li>
                <li>The CRM and website made from it, while they are checked and fixed</li>
                <li>What you type to change your CRM, with the names of your lists, fields, choices and stages</li>
              </ul>
            </section>
            <section>
              <h3>Never goes to an AI</h3>
              <ul role="list">
                <li>Your leads: no names, phone numbers or notes</li>
                <li>What people send through your website’s forms</li>
                <li>Your team, your email address and your password</li>
              </ul>
            </section>
          </div>
          <p>
            The AI services are Groq, and Google. Google steps in when Groq is busy, and compares what was made with your description. If this {BRAND} uses Google’s free plan, people at Google may read
            what is sent there. So leave customers’ names and numbers out of your description.
          </p>
        </Part>

        <Part title="Who can see your leads">
          <p>The people on the team of that CRM: owners, members and viewers. The database keeps every CRM apart from the others.</p>
          <p>An owner can make a rule that emails a lead’s name and contact details to a teammate, or sends the lead to a web address the owner chose.</p>
          <p>Whoever runs the server can open the database, as with any website.</p>
        </Part>

        <Part title="If you filled in a form on a website" id="visitors">
          <p>
            Your answers go to the business whose website it is. Its team reads them in {BRAND}. They are not sent to an AI, and that website sets no cookies.
          </p>
          <p>To have your answers changed or deleted, ask that business first. They can do it at once.{contact && ' If they don’t answer, write to us with the address of the website.'}</p>
        </Part>

        <Part title="Cookies">
          <p>One keeps you signed in, for up to 7 days. One remembers which stages you folded on a board, for a year. Neither follows you to other websites.</p>
          <p>There are no ads and no visitor statistics here. A description you have not sent yet is kept in your own browser, so that it is not lost.</p>
        </Part>

        <Part title="How long we keep it">
          <dl>
            <Row name="A demo">Deleted after a day, with everything in it. Only a CRM that also has an owner with an account stays.</Row>
            <Row name="A lead">Gone as soon as someone on the team deletes it.</Row>
            <Row name="Everything else">Until you ask us to delete it.</Row>
            <Row name="Backups">Made each night and before each update, stored apart from the server, and kept for 14 days. What was deleted is gone from them after that.</Row>
          </dl>
        </Part>

        <Part title="How to have everything deleted" id="delete">
          {contact ? (
            <>
              <p>
                There is no button for it yet. Write to us from the email address of your account, and say if you want one CRM deleted or all of them with your account.
              </p>
              <a className={css.contact} href={`mailto:${contact}`}>
                {contact}
              </a>
            </>
          ) : (
            <p>
              There is no button for it yet, and whoever runs this {BRAND} has not given a contact address. So this page can’t tell you whom to write to. Ask the person who gave you the link to this
              website.
            </p>
          )}
        </Part>
      </div>
    </Shop>
  )
}

const Part = ({ title, id, children }: { title: string; id?: string; children: ReactNode }) => (
  <section id={id} className={css.part}>
    <h2>{title}</h2>
    <div>{children}</div>
  </section>
)

const Row = ({ name, children }: { name: string; children: ReactNode }) => (
  <div>
    <dt>{name}</dt>
    <dd>{children}</dd>
  </div>
)
