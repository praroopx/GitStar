import type { CrmObject, CrmRecord, Field, Teammate } from '../../../../api/src/blueprint'
import { linkFor, text } from './facts'
import css from './table.module.css'

const isNumber = (field: Field) => field.type === 'number' || field.type === 'money'

type Props = { object: CrmObject; records: CrmRecord[]; people: Teammate[]; onOpen: (record: CrmRecord) => void }

export function Table({ object, records, people, onOpen }: Props) {
  const [title, ...details] = object.fields as [Field, ...Field[]]
  return (
    <div className={css.table} role="region" aria-label={object.plural} tabIndex={0}>
      <table>
        <thead>
          <tr>
            <th scope="col">{title.name}</th>
            {object.stages.length > 0 && <th scope="col">Stage</th>}
            {details.map((field) => (
              <th key={field.id} scope="col" className={isNumber(field) ? css.number : undefined}>
                {field.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {records.map((record) => (
            <tr key={record.id}>
              <th scope="row">
                <button id={record.id} type="button" onClick={() => onOpen(record)}>
                  {text(title, record.data[title.id], people)}
                </button>
              </th>
              {object.stages.length > 0 && <td>{object.stages.find((s) => s.id === record.stageId)?.name}</td>}
              {details.map((field) => {
                const value = text(field, record.data[field.id], people)
                const link = value && linkFor(field.type, value)
                return (
                  <td key={field.id} className={isNumber(field) ? css.number : undefined}>
                    {link ? <a href={link}>{value}</a> : value}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
