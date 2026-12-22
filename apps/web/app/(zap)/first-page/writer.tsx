'use client'

import { useRef } from 'react'
import css from './first-page.module.css'
import { useLive } from './live'

const starts = ['We are a … in …', 'People usually find us by …', 'When someone asks about the price, we …', 'We lose people when …']

export function Writer() {
  const live = useLive()
  const about = useRef<HTMLTextAreaElement>(null)

  function begin(sentence: string) {
    const box = about.current!
    const before = box.value && !/\s$/.test(box.value) ? `${box.value} ` : box.value
    box.value = (before + sentence.replace(/ ?….*$/, ' ')).slice(0, box.maxLength)
    box.focus()
  }

  return (
    <section className={`${css.section} ${css.last}`}>
     <div className={`${css.wrap} ${css.ending}`}>
      <div>
        <h2>Tell it how your day goes.</h2>
        <ul className={css.starts} aria-label="Ways to begin" role="list">
          {starts.map((sentence) => (
            <li key={sentence}>
              {live ? (
                <button type="button" onClick={() => begin(sentence)}>
                  {sentence}
                </button>
              ) : (
                <span>{sentence}</span>
              )}
            </li>
          ))}
        </ul>
      </div>
      <form className={`${css.sheet} ${css.writer}`} action="/new">
        <label htmlFor="about">Your business, in your own words</label>
        <textarea ref={about} id="about" name="about" maxLength={300} placeholder="We are a gym in Baner with two trainers. Most people ask about the monthly fee first, and we invite them for a free trial." />
        <div className={css.send}>
          <span>A sentence or two is enough. The next page has room for the rest.</span>
          <button className={css.btn}>Start describing</button>
        </div>
      </form>
     </div>
    </section>
  )
}
