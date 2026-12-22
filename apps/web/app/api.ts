export type Problem = { status?: number; message: string; fields?: Record<string, string> }

export async function send<T = unknown>(method: string, path: string, body?: object): Promise<{ data: T } | Problem> {
  try {
    const response = await fetch(`/api/${path}`, {
      method,
      // A guest who makes an account still has the sign-in of the demo, and with it the API refuses links for another address.
      credentials: path === 'auth/send-verification-email' ? 'omit' : undefined,
      headers: body && { 'content-type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    const result = response.status === 204 ? undefined : await response.json().catch(() => undefined)
    if (response.ok) return { data: result }
    if (response.status === 401 && !path.startsWith('auth/')) {
      // The sign-in ended. Never answers, so the page stays as it is until the sign-in page opens.
      const { pathname } = window.location
      window.location.assign(pathname.startsWith('/build/') ? `/sign-in?next=${pathname}` : '/sign-in')
      return new Promise(() => {})
    }
    return { status: response.status, message: result?.message ?? 'Something went wrong. Please try again.', fields: result?.fields }
  } catch {
    return { message: 'Could not reach the server. Please try again.' }
  }
}
