import React, { useEffect, useRef, useState } from 'react'
import { Button, Skeleton } from 'antd'
import { byId, pageFile, targetOf, type Tab } from './model'

export function Panel({tab, active, navigate, onKey}: {
  tab: Tab
  active: boolean
  navigate: (next: Tab | 'home' | 'credits') => void
  onKey: (event: KeyboardEvent) => void
}) {
  const frame = useRef<HTMLIFrameElement>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retry, setRetry] = useState(0)
  const entry = byId.get(tab.id)!
  const current = useRef({navigate, onKey})
  current.current = {navigate, onKey}
  const title = entry.label[tab.lang]!
  const src = './' + pageFile(tab) + tab.hash

  useEffect(() => {
    if (status !== 'loading') return
    const timer = window.setTimeout(() => setStatus('error'), 15000)
    return () => clearTimeout(timer)
  }, [status, retry])

  useEffect(() => {
    const node = frame.current
    if (!node || status !== 'ready') return
    const doc = node.contentDocument
    if (active) {
      if (entry.kind === 'game') node.focus({preventScroll:true})
    } else {
      doc?.querySelectorAll('video, audio').forEach(el => (el as HTMLMediaElement).pause())
      if (entry.kind === 'game') node.contentWindow?.dispatchEvent(new Event('blur'))
    }
  }, [active, status, entry.kind])

  function loaded() {
    const doc = frame.current?.contentDocument
    if (!doc || !doc.querySelector('#main') || doc.location.pathname.split('/').pop() !== pageFile(tab)) {
      setStatus('error')
      return
    }
    doc.addEventListener('click', event => {
      const link = (event.target as Element)?.closest<HTMLAnchorElement>('a[href]')
      if (!link || event.defaultPrevented || link.hasAttribute('download') || link.getAttribute('href')?.startsWith('#')) return
      const target = targetOf(link)
      if (!target) return
      event.preventDefault()
      if (typeof target !== 'string' && target.id === tab.id && target.lang === tab.lang && target.hash) {
        doc.location.hash = target.hash
      } else current.current.navigate(target)
    }, true)
    doc.addEventListener('keydown', event => current.current.onKey(event), true)
    setStatus('ready')
  }

  return <section className="panel" hidden={!active} aria-label={title}>
    {status === 'loading' && <div className="skeleton"><Skeleton active paragraph={{rows: 5}} /></div>}
    {status === 'error' ? <div className="empty">
      <h2>{tab.lang ? 'This tool could not be opened' : '工具打开失败'}</h2>
      <Button onClick={() => { setStatus('loading'); setRetry(n => n + 1) }}>{tab.lang ? 'Try again' : '重新打开'}</Button>
    </div> : <iframe ref={frame} key={retry} src={src} title={title} data-page={tab.id} onLoad={loaded}
      allow="clipboard-write; fullscreen" allowFullScreen referrerPolicy="no-referrer" />}
  </section>
}
