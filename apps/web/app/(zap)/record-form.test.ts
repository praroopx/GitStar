import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import type { CrmObject } from '../../../api/src/blueprint'
import { RecordForm } from './record-form'

test('an answer that is no longer one of the options stays in the form', () => {
  const object: CrmObject = {
    id: 'o',
    name: 'Student',
    plural: 'Students',
    stages: [],
    fields: [
      { id: 'name', name: 'Name', type: 'text', options: [] },
      { id: 'board', name: 'Board', type: 'choice', options: ['CBSE'] },
    ],
  }
  const nothing = () => {}
  const options = (board: string) => {
    const record = { id: 'r', stageId: null, data: { name: 'Riya', board } }
    const html = renderToStaticMarkup(createElement(RecordForm, { crm: 'c', canEdit: true, people: [], object, record, onClose: nothing, onSaved: nothing, onDeleted: nothing }))
    return html.match(/<option[^>]*>[^<]*/g)
  }
  assert.deepEqual(options('ICSE'), ['<option value="">Not set', '<option>CBSE', '<option value="ICSE" selected="">ICSE'])
  assert.deepEqual(options('CBSE'), ['<option value="">Not set', '<option selected="">CBSE'])
})
