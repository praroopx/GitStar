import { Notice } from './frame'

// Said plainly, instead of quietly opening another CRM where someone might add records by mistake.
export function NoAccess() {
  return (
    <Notice title="You can’t open this CRM">
      <p>It was not found, or you no longer have access to it.</p>
      <a className="button" href="/">
        Go to your CRMs
      </a>
    </Notice>
  )
}
