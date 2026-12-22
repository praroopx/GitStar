import type { Metadata } from 'next'
import type { ReactNode } from 'react'
import { BRAND } from '../../brand'
import door from '../auth.module.css'
import { Icon } from '../board/icons'
import lead from '../board/record-form.module.css'
import { Bands } from '../first-page/bands'
import page from '../first-page/first-page.module.css'
import { kindClass } from '../kinds'
import { Awning, opening, painted, Shutter } from '../street/street'
import { Try } from './board'
import css from './design.module.css'
import { Paints, Roll, Sample } from './live'
import { ices, mixed, walls } from './paints'

const description = `How ${BRAND} looks, and why: a painted shop street outside, frosted glass inside.`
export const metadata: Metadata = { title: `Design system, ${BRAND}`, description }

const icons = { plus: 'Add', move: 'Move', phone: 'Call', email: 'Email', fold: 'Fold' } as const

// Every part of the painted look needs this around it, and nothing frosted may be inside it: both use the same token names.
const Street = ({ className = '', id, children }: { className?: string; id?: string; children: ReactNode }) => (
  <div id={id} className={`street ${page.page} ${css.street} ${className}`}>
    {children}
  </div>
)

export default function DesignSystem() {
  return (
    <>
      <div className={css.hero}>
        <Street className={`dark ${css.outside}`}>
          <header className={css.top}>
            <a href="/" className={page.wordmark}>
              {BRAND}
            </a>
            <nav aria-label="On this page">
              <a href="#outside">Outside</a>
              <a href="#inside">Inside</a>
              <a href="#never">Never</a>
            </nav>
          </header>
          <div className={css.say}>
            <h1 className={painted}>
              Painted outside.<span className={page.hidden}> Frosted inside.</span>
            </h1>
            <p>Our design system has two looks. Before you sign in, {BRAND} is a shop on a painted street: flat colour, wide letters, an awning and a shutter.</p>
          </div>
        </Street>
        <div className={css.shop}>
          <Street className={css.only}>
            <Awning a="rose" />
          </Street>
          <div className={`air ${opening} ${css.frost} ${css.behind}`}>
            <div className={css.say}>
              <p className={css.big} aria-hidden="true">
                Frosted inside.
              </p>
              <p>Behind the counter is the CRM, where the owner works all day: ice, white, black ink and glass. The shutter is the way from one to the other.</p>
            </div>
            <Street className={css.only}>
              <Shutter open name={BRAND} />
            </Street>
          </div>
        </div>
      </div>

      <Street id="outside">
        <div className={`${page.wrap} ${css.head}`}>
          <h2 className={painted}>Eight colours for the street</h2>
          <p>Press a colour’s code to copy it. The numbers say how easy each text is to read there. Small text needs 4.5 or more. This page reads the colours from itself, so what you see is what we use.</p>
        </div>
        <Paints paints={walls} className={css.walls} />
        <div className={`${page.wrap} ${css.mixed}`}>
          <h3>Mixed from them, or used beside them</h3>
          <Paints paints={mixed} className={css.pots} />
        </div>

        <section className={`dark ${css.letters}`}>
          <div className={page.wrap}>
            <h2 className={page.hidden}>Letters outside</h2>
            <Sample className={`${painted} ${css.sign}`}>A sign painter makes letters wide and heavy.</Sample>
            <Sample className={css.second}>A heading is a little narrower.</Sample>
            <Sample className={css.third}>A small heading has normal width.</Sample>
            <Sample className={css.text}>
              Text is for reading, so it is calm. Every letter here is Anek Latin, made by Ek Type in Mumbai. It is one font file that can be thin or heavy, narrow or wide, so we never need a second typeface.
            </Sample>
          </div>
        </section>

        <div className={css.parts}>
          <section className={css.awnings}>
            <h3>Awning</h3>
            <p>It hangs between the sign and the shop. One scallop for each stripe.</p>
            <Awning a="marigold" />
            <Awning a="rose" b="bottle" />
            <Awning a="bottle" />
          </section>
          <section className={css.shut}>
            <div className={opening}>
              <Shutter name="Shut" />
            </div>
            <div>
              <h3>Shutter</h3>
              <p>Down means shut: a page that is not there, a website that is not published, the end of a page.</p>
            </div>
          </section>
          <section className={css.buttons}>
            <h3>Buttons</h3>
            <p>One hibiscus button on a screen, for the main action. Bottle is for the others, and underlined words for what matters least. These three do nothing.</p>
            <div>
              <button type="button" className={page.btn}>
                Start describing
              </button>
              <button type="button" className={`${page.btn} ${css.quiet}`}>
                Show the changes
              </button>
              <button type="button" className={css.link}>
                Look around first
              </button>
            </div>
          </section>
          <section className={css.fields}>
            <h3>Fields</h3>
            <p>The label stays above. A mistake is written next to its field, in words that help.</p>
            <div className={door.door}>
              <div className={door.field}>
                <label htmlFor="design-name">Your name</label>
                <div>
                  <input id="design-name" autoComplete="off" />
                </div>
              </div>
              <div className={door.field}>
                <label htmlFor="design-email">Email</label>
                <div>
                  <input id="design-email" defaultValue="asha@" autoComplete="off" aria-invalid="true" aria-describedby="design-wrong" />
                </div>
                <p id="design-wrong" className={css.wrong}>
                  Invalid email address
                </p>
              </div>
            </div>
          </section>
        </div>

        <section className={`${page.wrap} ${css.bands}`}>
          <div>
            <h3>Bands</h3>
            <p>What an owner wrote keeps its colour all the way to what it became. A band is flat and touches both ends.</p>
          </div>
          <div className={css.bench}>
            <blockquote>
              We invite the child for{' '}
              <mark className={kindClass(0)} data-to="band-demo">
                one free demo class.
              </mark>{' '}
              If they will think about it,{' '}
              <mark className={kindClass(1)} data-to="band-again">
                we call again after 3 days.
              </mark>
            </blockquote>
            <ul role="list">
              <li>New Lead</li>
              <li id="band-demo" className={kindClass(0)}>
                Demo Scheduled
              </li>
              <li>Awaiting Decision</li>
              <li id="band-again" className={kindClass(1)}>
                Follow Up
              </li>
            </ul>
            <Bands />
          </div>
        </section>

        <section className={css.moves}>
          <div className={page.wrap}>
            <div>
              <h2>One big movement: the shutter</h2>
              <p>It rolls up once on a page, when a shop opens. What is behind it is already there, so nobody waits for it.</p>
              <p>Everything else that moves is small and shows what happened: a lead flies from a form into its list, a band runs from the words to the result, a button goes down a little when you press it.</p>
            </div>
            <div>
              <Awning a="sky" />
              <Roll>
                <span className={painted}>Open</span>
              </Roll>
            </div>
          </div>
        </section>
      </Street>

      <div id="inside" className={`air ${css.frost} ${css.inside}`}>
        <div className={page.wrap}>
          <div className={css.intro}>
            <h2>Frosted glass, for the work</h2>
            <p>From here on nothing is painted. Someone looks at a CRM the whole day, so it is quiet: cold light behind everything, tinted glass on it, white cards on the glass. Black is for one thing at a time.</p>
          </div>

          <div className={css.panels}>
            <section className={css.glass}>
              <h3>Ice, white and black ink</h3>
              <Paints paints={ices} className={css.ice} />
            </section>

            <section className={css.glass}>
              <h3>A shade for each kind of lead</h3>
              <p>Used where words are joined to what they became. The pale half is for what is done or waiting. A seventh kind starts again with black.</p>
              <ol role="list" className={css.kinds}>
                {['First', 'Second', 'Third', 'Fourth', 'Fifth', 'Sixth'].map((name, i) => (
                  <li key={name} className={kindClass(i)}>
                    {name}
                  </li>
                ))}
              </ol>
            </section>

            <section className={css.glass}>
              <h3>Letters inside</h3>
              <p>The same typeface at normal width. Size and weight show what matters.</p>
              <Sample className={css.title}>Monthly Students</Sample>
              <Sample className={css.name}>Ishaan Kulkarni</Sample>
              <Sample className={css.plain}>Class 9, Maths, asked on WhatsApp</Sample>
            </section>

            <section className={css.glass}>
              <h3>Buttons and icons</h3>
              <p>One black button. An icon always has its name under it.</p>
              <div className={css.row}>
                <button type="button" className="button">
                  Add student
                </button>
                <button type="button" className="button quiet">
                  Cancel
                </button>
                <button type="button" className="button" disabled>
                  Saving…
                </button>
              </div>
              <ul role="list" className={css.icons}>
                {Object.entries(icons).map(([icon, name]) => (
                  <li key={icon}>
                    <Icon name={icon as keyof typeof icons} />
                    {name}
                  </li>
                ))}
              </ul>
            </section>

            <section className={css.glass}>
              <h3>Fine lines mean not yet</h3>
              <p>A place where a card can land, an empty list, a website that is not published.</p>
              <p className={css.hatched}>No leads here yet</p>
            </section>

            <section className={`${lead.sheet} ${css.lead}`}>
              <h3>A lead, open</h3>
              <label className={lead.stage}>
                <span>Stage</span>
                <select defaultValue="Follow Up">
                  <option>New Lead</option>
                  <option>Follow Up</option>
                  <option>Enrolled</option>
                </select>
              </label>
              <div className={lead.group}>
                <div className={lead.field} data-wide>
                  <label>
                    <span>Name (required)</span>
                    <input defaultValue="Ishaan Kulkarni" autoComplete="off" />
                  </label>
                </div>
                <div className={lead.field}>
                  <label>
                    <span>Class</span>
                    <select defaultValue="9">
                      <option>8</option>
                      <option>9</option>
                      <option>10</option>
                    </select>
                  </label>
                </div>
                <div className={lead.field}>
                  <label>
                    <span>Monthly Fee (₹)</span>
                    <input type="number" defaultValue="2500" autoComplete="off" />
                  </label>
                </div>
              </div>
              <div className={lead.foot}>
                <div className={lead.actions}>
                  <button type="button" className="button">
                    Save
                  </button>
                  <button type="button" className="button quiet">
                    Cancel
                  </button>
                </div>
              </div>
            </section>
          </div>

          <section className={css.work}>
            <h3>The board, to try</h3>
            <Try />
          </section>
        </div>
      </div>

      <Street id="never" className={`dark ${css.never}`}>
        <div className={page.wrap}>
          <h2 className={painted}>Never</h2>
          <div>
            <section>
              <h3>On the street and inside</h3>
              <ul role="list">
                <li>Invented customers, numbers or reviews</li>
                <li>Purple, neon and glow</li>
                <li>Sparkles and stars</li>
                <li>Small labels above headings</li>
                <li>01, 02, 03 in front of sections</li>
                <li>Rows of the same icon card</li>
                <li>Pill badges</li>
              </ul>
            </section>
            <section>
              <h3>On the street</h3>
              <ul role="list">
                <li>Glass. That is for inside</li>
                <li>Gradients on a wall</li>
                <li>White text on marigold, rose or sky</li>
                <li>Cream with terracotta</li>
                <li>Hard shadows that stand off to one side</li>
                <li>A picture of a street where a working page could be</li>
              </ul>
            </section>
            <section>
              <h3>Inside</h3>
              <ul role="list">
                <li>Paint. Only ice, white and black</li>
                <li>Two black things at once</li>
                <li>Blur where nothing passes behind</li>
                <li>Spinners and emoji</li>
              </ul>
            </section>
          </div>
        </div>
        <footer className={`${page.wrap} ${page.foot}`}>
          <nav aria-label="End of page">
            <a href="/">First page</a>
            <a href="https://github.com/praroopx/crm-maker">Code on GitHub</a>
            <a href="/sign-in">Sign in</a>
          </nav>
        </footer>
      </Street>
    </>
  )
}
