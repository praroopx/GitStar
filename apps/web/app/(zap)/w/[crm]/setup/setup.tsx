'use client'

import { useRouter } from 'next/navigation'
import { useRef, useState, useTransition } from 'react'
import { flushSync } from 'react-dom'
import type { Blueprint } from '../../../../../../api/src/blueprint'
import type { Version } from '../../../../../../api/src/change'
import { send } from '../../../../api'
import { Brand, SaveTemplate } from './brand'
import { Change } from './change'
import { History, type Saved } from './history'
import css from './setup.module.css'

type Props = { id: string; name: string; logo: string | null; owner: boolean; blueprint: Blueprint; versions: Version[] }

export function Setup({ id, name, logo, owner, blueprint, versions }: Props) {
  const router = useRouter()
  const [loading, load] = useTransition()
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<Saved>()
  const result = useRef<HTMLDivElement>(null)
  const refresh = () => load(() => router.refresh())
  const newest = versions[0]!.version

  // The button that was pressed goes away, so the focus moves to what came instead of it.
  function tell(news: Saved) {
    flushSync(() => setSaved(news))
    result.current!.focus()
    refresh()
  }

  async function goBack(to: number, base: number, undoing = false) {
    setSaving(true)
    const answer = await send<{ version: number }>('POST', `crm/${id}/versions/${to}/restore`, { base })
    setSaving(false)
    if ('data' in answer) return tell(undoing ? { text: 'Undone. Everything is as it was before.' } : { text: 'Done. You went back.', undo: { to: base, base: answer.data.version } })
    const late = answer.status === 409
    tell({ text: late ? 'This CRM changed in the meantime, maybe by a teammate, so nothing was saved. The newest changes are here now.' : answer.message, bad: true })
  }

  return (
    <div className={css.page}>
      <header className={css.head}>
        <h1>Setup</h1>
        <p>{owner ? 'Change what this CRM has, whenever your work changes.' : 'What was changed in this CRM. Only an owner can change it.'}</p>
      </header>
      <div className={css.main}>
        {owner && (
          <Change
            id={id}
            blueprint={blueprint}
            newest={newest}
            refresh={refresh}
            onStart={() => setSaved(undefined)}
            onSaved={(base, version) => tell({ text: 'Saved.', undo: { to: base, base: version } })}
          />
        )}
        <History versions={versions} owner={owner} busy={saving || loading} saved={saved} result={result} onGoBack={goBack} />
      </div>
      {owner && (
        <div className={css.side}>
          <Brand id={id} name={name} logo={logo} refresh={refresh} />
          <SaveTemplate id={id} name={name} />
        </div>
      )}
    </div>
  )
}
