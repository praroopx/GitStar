'use client'

import type { FocusEvent } from 'react'
import { DemoButton } from '../demo-button'
import { Awning, opening, painted, Shutter } from '../street/street'
import page from './first-page.module.css'
import { shops } from './shop-list'
import css from './shops.module.css'

// While the page scroll moves the street, a browser can't bring a shop into view for the keyboard. Scrolling the page does it.
function walkTo(event: FocusEvent<HTMLLIElement>) {
  const shop = event.currentTarget
  const track = shop.parentElement!
  if (!track.getAnimations().length) return
  const { left, right, top, bottom } = event.target.getBoundingClientRect()
  if (left >= 0 && right <= innerWidth && top >= 0 && bottom <= innerHeight) return
  const street = track.closest('section')!
  // The section is as much taller than the screen as the street is wider, so a pixel down is a pixel along.
  const along = Math.min(shop.getBoundingClientRect().left - track.getBoundingClientRect().left, street.offsetHeight - innerHeight)
  requestAnimationFrame(() => scrollTo({ top: street.offsetTop + along, behavior: 'instant' }))
}

export const Shops = () => (
  <section id="shops" className={css.shops}>
    <div className={css.frame}>
      <div className={`${page.wrap} ${css.head}`}>
        <h2>Six shops, ready to open</h2>
        <p>Each one has its own website, lists and stages, and made-up leads to try them with. Open one and change what you like. You need no account, and it is all deleted after a day.</p>
      </div>
      <ul role="list" className={css.track}>
        {shops.map(({ template, name, awning, kinds }) => (
          <li key={template} className={`${css.shop} ${css[template]}`} onFocus={walkTo}>
            <h3 className={`${css.name} ${painted}`}>{name}</h3>
            <div className={css.shade}>
              <Awning a={awning[0]} b={awning[1]} />
            </div>
            <div className={css.front}>
              {kinds.map(({ plural, stages }) => (
                <div key={plural} className={css.pane}>
                  <h4>{plural}</h4>
                  <ol role="list" aria-label={`Stages of ${plural}`}>
                    {stages.map((stage) => (
                      <li key={stage}>{stage}</li>
                    ))}
                  </ol>
                </div>
              ))}
              <div className={css.door}>
                <div className={`${opening} ${css.way}`}>
                  <span className={painted} aria-hidden="true">
                    Open
                  </span>
                  <Shutter />
                </div>
                <DemoButton template={template} className={css.open}>
                  Open this shop<span className={page.hidden}>: {name}</span>
                </DemoButton>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  </section>
)
