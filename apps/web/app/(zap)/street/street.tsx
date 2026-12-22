import type { CSSProperties } from 'react'
import css from './street.module.css'

type Colour = 'marigold' | 'bottle' | 'rose' | 'sky' | 'whitewash' | 'hibiscus' | 'night'

export const painted = css.painted!
export const opening = css.opening!

export const Awning = ({ a, b = 'whitewash' }: { a: Colour; b?: Colour }) => (
  <div className={css.awning} style={{ '--a': `var(--${a})`, '--b': `var(--${b})` } as CSSProperties} aria-hidden="true" />
)

// Put it last in an element with the class `opening`. When it is open, it rolls up once and shows what is behind it.
// The page behind it is always there, so nothing waits for the movement and nothing is hidden without it.
export const Shutter = ({ open, name }: { open?: boolean; name?: string }) => (
  <div className={css.shutter} data-open={open || undefined} aria-hidden="true">
    {name && <span className={css.painted}>{name}</span>}
  </div>
)
