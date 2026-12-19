import { Describe } from '../describe'
import { getCrms, getPerson } from '../server'
import { Top } from '../top'

export default async function New() {
  const [person, crms] = await Promise.all([getPerson(), getCrms()])
  return (
    <div className="narrow wide">
      <Top person={person.name} crms={crms} />
      <Describe />
    </div>
  )
}
