'use client'

import { useState } from 'react'
import type { CrmObject, CrmRecord } from '../../../../api/src/blueprint'
import { Board } from '../board/board'
import { glide } from '../board/glide'
import shell from '../board/shell.module.css'
import desk from '../desk.module.css'
import css from './design.module.css'

const students: CrmObject = {
  id: 'students',
  name: 'Student',
  plural: 'Monthly Students',
  fields: [
    { id: 'name', name: 'Name', type: 'text', options: [] },
    { id: 'class', name: 'Class', type: 'choice', options: ['8', '9', '10'] },
    { id: 'subject', name: 'Subject', type: 'choice', options: ['Maths', 'Science', 'Both'] },
    { id: 'fee', name: 'Monthly Fee', type: 'money', options: [] },
  ],
  stages: [
    { id: 'new', name: 'New Lead' },
    { id: 'demo', name: 'Demo Scheduled' },
    { id: 'follow', name: 'Follow Up' },
    { id: 'enrolled', name: 'Enrolled' },
  ],
}

const lead = (stageId: string, name: string, grade: string, subject: string, fee: number): CrmRecord => ({
  id: `lead-${name.split(' ')[0]!.toLowerCase()}`,
  stageId,
  data: { name, class: grade, subject, fee },
})
const start = [
  lead('new', 'Ishaan Kulkarni', '9', 'Maths', 2500),
  lead('new', 'Ananya Iyer', '10', 'Both', 4500),
  lead('demo', 'Kabir Shaikh', '10', 'Both', 4500),
  lead('follow', 'Sneha Patel', '9', 'Science', 2500),
  lead('enrolled', 'Zoya Khan', '8', 'Both', 4500),
]

// The board from inside a CRM, with made-up leads that stay on this page.
export function Try() {
  const [records, setRecords] = useState(start)
  const [shown, setShown] = useState('new')
  const [said, setSaid] = useState('Move a lead: drag it, or press its Move button. The leads are made up, and nothing is saved.')
  return (
    <div className={`${desk.desk} ${css.desk}`}>
      <div className={`${shell.main} kind-0`}>
        <Board
          crm="design"
          object={students}
          records={records}
          people={[]}
          canEdit
          empty=""
          moving={[]}
          folds={{}}
          shown={shown}
          onShow={setShown}
          onOpen={(record) => setSaid(`In a CRM, everything about ${record.data.name} opens here.`)}
          onMove={(record, stageId, carried) => {
            glide(() => setRecords((all) => all.map((one) => (one.id === record.id ? { ...one, stageId } : one))), carried)
            // The menu closed and its button moved away, so the keyboard goes on from the lead.
            if (!carried.box) document.getElementById(record.id)?.focus()
            setSaid(`${record.data.name} is now in ${students.stages.find(({ id }) => id === stageId)!.name}.`)
          }}
        />
      </div>
      <p role="status">{said}</p>
    </div>
  )
}
