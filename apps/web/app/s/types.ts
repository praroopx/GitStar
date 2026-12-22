import type { Site, SiteForm, SiteSection } from '../../../api/src/site'
import type { Field } from '../../../api/src/blueprint'

export type FormField = Field & { required: boolean }
// What GET /api/site/:slug answers. `forms` is keyed by form id.
// Visitors don't get the ids of the record type, stage and fields behind a form.
export type PublicSection = Omit<SiteSection, 'form'> & { form: Pick<SiteForm, 'id' | 'button'> | null }
export type PublicSite = { site: Omit<Site, 'sections'> & { sections: PublicSection[] }; forms: Record<string, FormField[]>; logo?: string | null }
// With `preview`, forms can be seen and typed in but not sent.
export type SiteProps = PublicSite & { slug: string; preview?: boolean }
