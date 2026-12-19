import type { Site } from '../../../api/src/site'
import type { Field } from '../../../api/src/blueprint'

export type FormField = Field & { required: boolean }
// What GET /api/site/:slug answers. `forms` is keyed by form id.
export type PublicSite = { site: Site; forms: Record<string, FormField[]> }
// With `preview`, forms can be seen and typed in but not sent.
export type SiteProps = PublicSite & { slug: string; preview?: boolean }
