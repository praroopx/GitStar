import type { ReactNode } from 'react'
import { BRAND } from '../brand'
import first from './first-page/first-page.module.css'
import css from './frame.module.css'
import { Awning, opening, painted, Shutter } from './street/street'

// One thing to say in big letters inside the frosted app, when there is no CRM to show around it.
export function Notice({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={`air ${css.frame}`}>
      <header>
        <a href="/" className={css.wordmark}>
          {BRAND}
        </a>
      </header>
      <div className={css.notice}>
        <h1>{title}</h1>
        {children}
      </div>
    </div>
  )
}

type ShopProps = { wall: 'marigold' | 'rose' | 'sky'; title: string; sign?: ReactNode; children: ReactNode }

// A page outside a CRM is one shop front: the title is painted on the sign, and the shop below it reaches the ground.
export function Shop({ wall, title, sign, children }: ShopProps) {
  return (
    <div className={`street ${first.page} ${css.street}`} style={{ background: `var(--${wall})` }}>
      <div className={`${first.wrap} ${css.shop}`}>
        <header>
          <a href="/" className={first.wordmark}>
            {BRAND}
          </a>
        </header>
        <div className={`${css.sign} dark`}>
          <h1 className={painted}>{title}</h1>
          {sign}
        </div>
        <Awning a={wall === 'marigold' ? 'rose' : 'marigold'} />
        {children}
      </div>
    </div>
  )
}

// A shutter with what is behind it. It rolls up as soon as something on the page has data-opening.
export const Gate = ({ className = '', children }: { className?: string; children?: ReactNode }) => (
  <div className={`${opening} ${css.gate} ${className}`}>
    {children}
    <Shutter name={BRAND} />
  </div>
)

// The same as Notice, for a page outside a CRM: the sign says it, and the shop is shut.
export function ShutShop({ wall, title, room, children }: { wall: ShopProps['wall']; title: string; room?: string; children: ReactNode }) {
  return (
    <Shop wall={wall} title={title} sign={<div className={css.say}>{children}</div>}>
      <Gate className={css.shut}>
        <p className={css.room} aria-hidden="true">
          {room}
        </p>
      </Gate>
    </Shop>
  )
}
