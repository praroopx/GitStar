// What a build tells the owner while it works. In its own file, because the web app uses this type too.
export type Step = {
  kind: 'doing' | 'found' | 'fixed' | 'waiting'
  text: string
  at: string
  quote?: string // what the owner wrote that this is about
  kinds?: string[] // the kinds of leads there are now
  forms?: { name: string; kind: string }[] // the forms there are now, and which kind of lead each one makes
}
