import { BRAND } from '../../brand'
import { DemoButton } from '../demo-button'
import { Awning, Letters, opening, painted, Shutter } from '../street/street'
import { Checks } from './checks'
import { Counter } from './counter'
import { Example } from './example'
import css from './first-page.module.css'
import { How } from './how'
import { Night } from './night'
import { Questions } from './questions'
import { Shops } from './shops'
import { Typing } from './typing'
import { Writer } from './writer'

export function FirstPage() {
  return (
    <div className={`street ${css.page}`}>
      <Letters />
      <a className={css.skip} href="#start">
        Skip to the start box
      </a>

      <div className={css.hero}>
        <div className={css.wrap}>
          <header className={css.top}>
            <a className={css.wordmark} href="/">
              {BRAND}
            </a>
            <nav aria-label="Main">
              <a href="#how">How it works</a>
              <a href="#shops">Ready shops</a>
              <a href="#questions">Questions</a>
              <a href="/sign-in" className={css.door}>
                Sign in
              </a>
            </nav>
          </header>
          <div className={css.shop}>
            <div className={css.sign}>
              <h1 className={painted}>
                <span>Describe your business.</span> <span>Open it today.</span>
              </h1>
              <p>
                Write how your shop runs, the way you would tell a new employee. A few minutes later you have a website that brings in leads, and a CRM: one place that shows who asked and who to
                call next.
              </p>
              <div className={css.act}>
                {/* Plain HTML, so it also works before the page's script loads. */}
                <form className={css.start} action="/new">
                  <label htmlFor="start">Start with one sentence</label>
                  <div>
                    <input id="start" name="about" placeholder="We run a salon in Indiranagar and" autoComplete="off" maxLength={300} />
                    <button className={css.btn}>Start describing</button>
                  </div>
                </form>
                <DemoButton className={css.demo}>Look around a demo first</DemoButton>
              </div>
            </div>
            <div className={css.over}>
              <Awning />
            </div>
            <div className={`${opening} ${css.inside}`}>
              <Example />
              <Shutter open name={BRAND} />
            </div>
          </div>
        </div>
      </div>

      <How />
      <Typing />
      <Shops />
      <Counter />
      <Checks />
      <Night />
      <Questions />

      <Writer />
      <footer className={`${css.end} dark`}>
        <div className={`${css.wrap} ${css.foot}`}>
          <p>Zapfront is free while it is being tested.</p>
          <nav aria-label="End of page">
            <a href="/privacy">Privacy</a>
            <a href="/design">Design system</a>
            <a href="https://github.com/praroopx/crm-maker">Code on GitHub</a>
            <a href="/sign-in">Sign in</a>
          </nav>
        </div>
        <div className={css.closed}>
          <Shutter name={BRAND} />
        </div>
      </footer>
    </div>
  )
}
