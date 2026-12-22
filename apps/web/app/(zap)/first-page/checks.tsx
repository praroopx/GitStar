import { kindClass } from '../kinds'
import { painted } from '../street/street'
import { Bands } from './bands'
import css from './checks.module.css'
import shared from './first-page.module.css'

const [MONTHLY, CRASH, WHOLE] = [0, 1, -1].map(kindClass) as [string, string, string]

// Three stories, each one a painted stripe: what was written, what the check found, and what came of it.
export const Checks = () => (
  <section className={`${shared.section} ${css.checks}`} id="checks">
    <div className={shared.wrap}>
      <h2 className={painted}>It checks its own work and tells you what it found</h2>

      <div className={css.stories}>
        <blockquote className={CRASH} data-to="found-fee">
          “We also run a crash course in February and March for Class 10 only, at 6,000 rupees.”
        </blockquote>
        <div className={`${css.found} ${CRASH}`} id="found-fee" data-to="fixed-fee">
          <h3 className={painted}>Found</h3>
          <p>The website did not show the fee for the crash course.</p>
        </div>
        <div className={CRASH} id="fixed-fee">
          <h3 className={painted}>Fixed</h3>
          <p className={css.pair}>
            Crash course, Class 10 <b>₹6,000</b>
          </p>
        </div>

        <p className={css.nothing}>Nothing you wrote says this.</p>
        <div className={`${css.found} ${WHOLE}`} data-to="fixed-claim">
          <h3 className={painted}>Found</h3>
          <p>The website said “Best results in Pune”. You never wrote that.</p>
        </div>
        <div className={WHOLE} id="fixed-claim">
          <h3 className={painted}>Fixed</h3>
          <p>
            <s>Best results in Pune</s> is gone.
          </p>
        </div>

        <blockquote className={MONTHLY} data-to="cannot-remind">
          “Some pay late and we have to remind them.”
        </blockquote>
        <div className={`${css.found} ${MONTHLY}`} id="cannot-remind" data-to="tick-remind">
          <h3 className={painted}>Can’t do</h3>
          <p>It can’t write to parents, so it can’t remind them for you.</p>
        </div>
        <div className={MONTHLY} id="tick-remind">
          <h3 className={painted}>Instead</h3>
          <p>A “Reminder Sent” box to tick when you have done it.</p>
        </div>
        <Bands />
      </div>

      <div className={css.foot}>
        <p>Before you get the result, it compares the website and the CRM with your description, and fixes what it can. You can watch every step.</p>
        <p>It catches a lot, but not everything. Read your website once yourself before you publish it.</p>
      </div>
    </div>
  </section>
)
