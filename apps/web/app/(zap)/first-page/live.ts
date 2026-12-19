import { useSyncExternalStore } from 'react'

const never = () => () => {}

// False in the HTML from the server and until the page's script runs, so nothing invites a click it can't answer.
export const useLive = () => useSyncExternalStore(never, () => true, () => false)
