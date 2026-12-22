// Where to go after signing in. Only an invite link, a build, or the page for describing a business,
// so a crafted address can't send people to another website.
export function comeBack(next: unknown): { path: string; about?: string } | undefined {
  if (typeof next !== 'string') return undefined
  if (/^\/join\/[\w-]+$|^\/build\/[0-9a-f-]{36}$/.test(next)) return { path: next }
  if (next === '/new' || next === '/new?start=ready') return { path: next, about: '' }
  if (!next.startsWith('/new?about=')) return undefined
  const about = new URLSearchParams(next.slice('/new?'.length)).get('about') ?? ''
  return { path: `/new?about=${encodeURIComponent(about)}`, about }
}

// The next page on the way, which has to know it too.
export const withNext = (page: string, next?: string) => (next ? `${page}${page.includes('?') ? '&' : '?'}${new URLSearchParams({ next })}` : page)
