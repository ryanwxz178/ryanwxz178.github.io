import catalog from './catalog.json'

export type Language = 0 | 1
export type Section = 'home' | 'favorites' | 'recent' | number
export type Entry = (typeof catalog.entries)[number]
export type View = 'grid' | 'list'
export type Preferences = {
  language: Language
  favorites: string[]
  recent: string[]
  trackRecent: boolean
  view: View
  compact: boolean
}
export type Tab = { id: string; lang: Language; hash: string }

declare global {
  const APP_VERSION: string
  interface Window {
    ipc?: { postMessage: (message: string) => void }
    workshopPreferences?: unknown
    workshopPlatform?: 'macos' | 'windows' | 'linux'
  }
}

export const { groups, entries, picks } = catalog
export const byId = new Map(entries.map(entry => [entry.id, entry]))
export const icons: Record<string, string> = catalog.icons
export const isMac = window.workshopPlatform ? window.workshopPlatform === 'macos' : /Mac/.test(navigator.platform)
export const shortcut = isMac ? '⌘ K' : 'Ctrl K'
const key = 'little-workshop.preferences.v1'

function readIds(source: unknown, max: number): string[] {
  if (!Array.isArray(source)) return []
  return [...new Set(source.filter(id => typeof id === 'string' && byId.has(id)))].slice(0, max)
}

export function loadPreferences(): Preferences {
  let raw: unknown = window.workshopPreferences
  if (!window.ipc) {
    try { raw = JSON.parse(localStorage.getItem(key) || '{}') } catch { /* Private mode. */ }
  }
  const data = (raw || {}) as Partial<Preferences>
  return {
    language: data.language === 1 ? 1 : 0,
    favorites: readIds(data.favorites, entries.length),
    recent: data.trackRecent === false ? [] : readIds(data.recent, 20),
    trackRecent: data.trackRecent !== false,
    view: data.view === 'list' ? 'list' : 'grid',
    compact: data.compact === true,
  }
}

export function send(action: string, payload?: unknown) {
  window.ipc?.postMessage(JSON.stringify({ action, payload }))
}

export function persist(prefs: Preferences) {
  if (window.ipc) send('preferences', prefs)
  else localStorage.setItem(key, JSON.stringify(prefs))
}

export function toggle(list: string[], id: string) {
  return list.includes(id) ? list.filter(item => item !== id) : [id, ...list]
}

export function available(ids: string[], lang: Language) {
  return ids.map(id => byId.get(id)).filter((v): v is Entry => !!v?.label[lang])
}

export function search(value: string, lang: Language) {
  const norm = (v: string) => v.normalize('NFKC').toLowerCase()
  const query = norm(value).trim()
  if (!query) return []
  const words = query.split(/\s+/)
  const score = (e: Entry) => {
    const name = norm(e.label[lang] || '')
    const text = norm([e.id, ...e.label, ...e.summary, e.search].join(' '))
    if (!name || !words.every(word => text.includes(word))) return 0
    if (name === query) return 5
    if (name.startsWith(query)) return 4
    if (name.includes(query)) return 3
    return e.kind === 'game' ? 1 : 2
  }
  return entries.map(entry => ({entry, score: score(entry)}))
    .filter(p => p.score > 0).sort((a, b) => b.score - a.score).map(p => p.entry)
}

export function pageFile(tab: Tab) {
  return (tab.lang ? 'en-' : '') + tab.id + '.html'
}

export function targetOf(link: HTMLAnchorElement): Tab | 'home' | 'credits' | null {
  const dest = new URL(link.href)
  if (dest.origin !== location.origin || !dest.pathname.startsWith(new URL('./', location.href).pathname)) return null
  const file = dest.pathname.split('/').at(-1)!
  if (file === 'index.html' || file === 'en.html') return 'home'
  if (file === 'licenses.txt') return 'credits'
  const match = /^(en-)?([a-z0-9-]+)\.html$/.exec(file)
  if (!match) return null
  const lang = match[1] ? 1 : 0
  const id = match[2]
  if (!byId.get(id)?.label[lang]) return null
  return { id, lang, hash: dest.hash }
}
