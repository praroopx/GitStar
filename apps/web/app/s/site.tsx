import type { CSSProperties } from 'react'
import type { Site } from '../../../api/src/site'
import { palette } from './colours'
import { fonts } from './fonts'
import { SiteForm } from './site-form'
import css from './site.module.css'
import { fit, isTall, splitPrice } from './text'
import type { SiteProps, PublicSection } from './types'

type Tone = 'paper' | 'tint' | 'colour' | 'dark'

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

// Which sections stand on colour. Two coloured sections never touch, so each one keeps its edge.
function tones(style: Site['style'], sections: PublicSection[]) {
  const firstForm = sections.findIndex((s) => s.form)
  const wish = (section: PublicSection, i: number): Tone => {
    if (style === 'classic') return 'paper'
    if (style === 'calm') return i === firstForm || section.kind === 'prices' ? 'tint' : 'paper'
    if (section.kind === 'cards' || section.kind === 'questions') return 'paper'
    return section.kind === 'text' || (section.form && i !== firstForm) ? 'dark' : 'colour'
  }
  let before: Tone = style === 'bold' ? 'colour' : 'paper'
  return sections.map((section, i) => (before = before === 'paper' ? wish(section, i) : 'paper'))
}

export function SiteView({ site, forms, slug, logo, preview = false }: SiteProps) {
  const [first, ...others] = site.sections
  const hasHero = first?.kind === 'hero'
  const hero = hasHero ? first : { heading: site.title, text: '', items: [] }
  const sections = hasHero ? others : site.sections
  const tone = tones(site.style, sections)
  const withForm = sections.filter((s) => s.form && forms[s.form.id])
  const main = withForm[0]
  const variables = Object.fromEntries(Object.entries(palette(site.colour, site.style)).map(([name, value]) => [`--${name}`, value]))
  const tall = isTall(site.sections.map((s) => s.heading).join(''))
  const named = !hero.heading.toLowerCase().includes(site.title.toLowerCase())

  return (
    // The language is not known, and the page around this says English.
    <div className={join(css.site, css[site.style], fonts[site.style], tall && css.tall)} style={variables as CSSProperties} lang="" dir="auto">
      <header className={join(css.hero, hero.items.length > 0 && css.withItems)}>
        <div className={css.sign}>
          {(named || logo) && (
            <p className={join(css.name, !!logo && css.branded)}>
              {/* The name stands next to it, or in the heading below. */}
              {logo && <img src={logo} alt="" />}
              {named && <span>{site.title}</span>}
            </p>
          )}
          <div className={css.fit}>
            <h1 style={fit(hero.heading) as CSSProperties}>{hero.heading}</h1>
          </div>
          {(hero.text || main) && (
            <div className={css.pitch}>
              {hero.text && <p className={css.lede}>{hero.text}</p>}
              {main && (
                <div className={css.ways}>
                  <a className={css.button} href={`#${main.form!.id}`}>
                    {main.form!.button}
                  </a>
                  {withForm.slice(1).map((s) => (
                    <a key={s.form!.id} className={css.way} href={`#${s.form!.id}`}>
                      {s.heading}
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        {hero.items.length > 0 && <Items section={{ kind: 'hero', items: hero.items }} />}
      </header>
      {sections.map((section, i) => (
        <section key={i} id={section.form?.id} className={join(css.section, css[section.kind], css[tone[i]!])}>
          <div className={css.inner}>
            <div className={css.intro}>
              <h2 style={fit(section.heading) as CSSProperties}>{section.heading}</h2>
              {section.text && section.kind !== 'text' && <p className={css.lede}>{section.text}</p>}
            </div>
            <div className={css.body}>
              {section.text && section.kind === 'text' && <p className={section.text.length <= 220 ? css.statement : css.prose}>{section.text}</p>}
              {section.items.length > 0 && <Items section={section} closed={site.style === 'calm'} />}
              {section.form && forms[section.form.id] && (
                <SiteForm slug={slug} id={section.form.id} button={section.form.button} fields={forms[section.form.id]!} title={site.title} preview={preview} />
              )}
            </div>
          </div>
        </section>
      ))}
      <footer className={css.footer}>
        <p className={css.name} style={fit(site.title) as CSSProperties}>
          {site.title}
        </p>
        {main && sections.at(-1) !== main && (
          <a className={css.way} href={`#${main.form!.id}`}>
            {main.heading}
          </a>
        )}
        {/* Ours, not the owner's, so not in their preview. */}
        {!preview && (
          <p className={css.ours} lang="en" dir="ltr">
            <a href="/privacy#visitors">Privacy</a>
            <a href={`/report?site=${slug}`} rel="nofollow">
              Report this website
            </a>
          </p>
        )}
      </footer>
    </div>
  )
}

function Items({ section: { kind, items }, closed = false }: { section: Pick<PublicSection, 'kind' | 'items'>; closed?: boolean }) {
  const List = kind === 'steps' ? 'ol' : 'ul'
  const look = kind === 'cards' || kind === 'steps' || kind === 'prices' || kind === 'questions' ? css[`${kind}List`] : css.facts
  return (
    // The role stays because Safari forgets lists that have no bullets.
    <List role="list" className={look} data-count={Math.min(items.length, 5)} data-odd={items.length % 2 === 1 || undefined} style={{ '--n': items.length } as CSSProperties}>
      {items.map((item, i) => {
        const { amount, rest } = kind === 'prices' ? splitPrice(item.text) : { amount: '', rest: item.text }
        if (kind === 'questions' && closed && item.text)
          return (
            <li key={i}>
              <details open={i === 0}>
                <summary>
                  <h3>{item.title}</h3>
                </summary>
                <p>{item.text}</p>
              </details>
            </li>
          )
        return (
          <li key={i} style={{ '--i': i } as CSSProperties}>
            <h3 aria-level={kind === 'hero' ? 2 : undefined}>{item.title}</h3>
            {amount && <p className={css.amount}>{amount}</p>}
            {rest && <p>{rest}</p>}
          </li>
        )
      })}
    </List>
  )
}
