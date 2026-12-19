import type { CrmObject, Data, Field, Teammate } from '../../../../api/src/blueprint'
import { show } from '../format'

// Amounts are in rupees, grouped the Indian way: ₹1,25,000.
export const text = (field: Field, value: Data[string] | undefined, people: Teammate[]) =>
  field.type === 'money' && typeof value === 'number'
    ? value.toLocaleString('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })
    : show(field, value, people)

// Short, for a card: no year when it is this year.
export function short(field: Field, value: Data[string] | undefined, people: Teammate[]) {
  const full = text(field, value, people)
  return field.type === 'date' ? full.replace(` ${new Date().getFullYear()}`, '') : full
}

// Options such as 8, 9 and 10 mean nothing without their question.
export const withName = (field: Field, value: string) => (/\p{L}/u.test(value) ? value : `${field.name} ${value}`)

// What to call or write to. People type anything into a phone field, so it can also be nothing.
export function linkFor(type: Field['type'], value: unknown): string | undefined {
  if (type === 'email') return `mailto:${encodeURIComponent(String(value)).replaceAll('%40', '@')}`
  if (type !== 'phone') return
  const number = String(value).replace(/[^\d+]/g, '')
  return number.length >= 3 ? `tel:${number}` : undefined
}

export type Facts = { about: Field[]; contact?: Field; labelled: Field[]; ticked: Field[] }

// The few filled fields that help most when you look over a list of leads, picked by type because every CRM has its own.
export function factsOf({ fields }: CrmObject, data: Data): Facts {
  const filled = fields.slice(1).filter(({ id }) => data[id] !== undefined)
  const of = (...types: Field['type'][]) => types.flatMap((type) => filled.filter((field) => field.type === type))
  return {
    about: of('choice', 'text', 'person').slice(0, 2),
    contact: of('phone', 'email')[0],
    labelled: of('money', 'date', 'number').slice(0, 2),
    ticked: of('checkbox').filter(({ id }) => data[id] === true).slice(0, 2),
  }
}
