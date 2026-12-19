// The colour of a kind of lead is its place in the CRM, so it is the same on every page. The seventh starts again.
export const kindClass = (index: number) => (index < 0 ? 'kind-none' : `kind-${index % 6}`)
