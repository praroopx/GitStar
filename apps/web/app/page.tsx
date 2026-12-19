import { redirect } from 'next/navigation'
import { getCrms } from './server'

export default async function Home() {
  const [newest] = await getCrms()
  redirect(newest ? `/w/${newest.id}` : '/new')
}
