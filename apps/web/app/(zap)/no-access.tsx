import Link from 'next/link'

// Said plainly, instead of quietly opening another CRM where someone might add records by mistake.
export function NoAccess() {
  return (
    <div className="narrow">
      <h1>You can&apos;t open this CRM</h1>
      <p>It was not found, or you no longer have access to it.</p>
      <p>
        <Link href="/">Go to your CRMs</Link>
      </p>
    </div>
  )
}
