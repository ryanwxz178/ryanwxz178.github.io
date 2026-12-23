import React, { useCallback, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import {
  App, Button, ConfigProvider, Dropdown, Input, Modal, Switch, theme, type InputRef,
} from 'antd'
import zhCN from 'antd/locale/zh_CN'
import enUS from 'antd/locale/en_US'
import {
  AppstoreOutlined, CheckOutlined, ClockCircleOutlined, CloseOutlined, DownOutlined,
  FolderOpenOutlined, GlobalOutlined, HomeOutlined, MenuFoldOutlined, MenuUnfoldOutlined,
  SearchOutlined, SettingOutlined, StarFilled, StarOutlined,
} from '@ant-design/icons'
import { Glyph, Library } from './Library'
import { Panel } from './Panel'
import {
  available, byId, entries, groups, isMac, loadPreferences, persist, search,
  send, shortcut, toggle, type Language, type Preferences, type Section, type Tab,
} from './model'

const keyOf = (tab: Tab) => tab.lang + ':' + tab.id
const initial = loadPreferences()
const darkQuery = window.matchMedia('(prefers-color-scheme: dark)')

function Workshop({prefs, patch}: {prefs: Preferences; patch: (data: Partial<Preferences>) => void}) {
  const {message, modal: dialogs} = App.useApp()
  const checkingClose = useRef(false)
  const [section, setSection] = useState<Section>('home')
  const [query, setQuery] = useState('')
  const [tabs, setTabs] = useState<Tab[]>([])
  const [active, setActive] = useState('')
  const [modal, setModal] = useState<'settings' | 'credits' | null>(null)
  const searchBox = useRef<InputRef>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const strip = useRef<HTMLDivElement>(null)
  const current = tabs.find(tab => keyOf(tab) === active)
  const lang = prefs.language
  const t = (zh: string, en: string) => lang ? en : zh
  const isPlaying = current && (current.id === 'games' || byId.get(current.id)?.kind === 'game')
  const remember = (id: string) => {
    if (prefs.trackRecent && byId.get(id)?.kind !== 'page') patch({recent:[id, ...prefs.recent.filter(v => v !== id)].slice(0, 20)})
  }

  function home(next: Section = 'home') {
    setActive('')
    setQuery('')
    setSection(next)
    scroller.current?.scrollTo(0, 0)
  }

  function activate(tab: Tab) {
    setActive(keyOf(tab))
    remember(tab.id)
  }

  function navigate(target: Tab | 'home' | 'credits') {
    if (target === 'home') return home()
    if (target === 'credits') return setModal('credits')
    const existing = tabs.find(tab => keyOf(tab) === keyOf(target))
    if (existing) {
      if (target.hash && existing.hash !== target.hash) {
        setTabs(tabs.map(tab => tab === existing ? target : tab))
      }
    } else {
      if (tabs.length >= 8) {
        void message.info(t('已打开 8 个标签。请先关闭一个，再打开其他工具。', 'Close one of the eight open tabs to continue.'))
        return
      }
      setTabs([...tabs, target])
    }
    activate(target)
  }

  function open(id: string) {
    const entry = byId.get(id)
    if (entry?.label[lang]) navigate({id, lang, hash:''})
  }

  // Removing an iframe bypasses the browser's normal beforeunload prompt.
  // Ask PhotoCraft's own dirty-state handler, including tabs in the background.
  function hasUnsavedWork(tab: Tab) {
    if (tab.id !== 'photocraft') return false
    const frame = document.querySelector<HTMLIFrameElement>('iframe[data-page="photocraft"][data-lang="' + tab.lang + '"]')
    const target = frame?.contentWindow
    return !!target && !target.dispatchEvent(new Event('beforeunload', {cancelable:true}))
  }

  function confirmClose(tab?: Tab) {
    const quit = !tab
    if (checkingClose.current) {
      if (quit) send('exit', false)
      return
    }
    const dirty = (tab ? [tab] : tabs).find(hasUnsavedWork)
    if (!dirty) {
      if (tab) remove(tab)
      else send('exit', true)
      return
    }
    checkingClose.current = true
    setActive(keyOf(dirty))
    setModal(null)
    dialogs.confirm({
      title: t('PhotoCraft 中有未保存的修改', 'Unsaved changes in PhotoCraft'),
      content: t('关闭后无法恢复。可以先返回编辑器保存作品。', 'Closing will discard these changes. Return to the editor to save your work.'),
      autoFocusButton: 'cancel',
      okText: quit ? t('放弃修改并退出','Discard and quit') : t('放弃修改并关闭','Discard and close'),
      okButtonProps: { danger:true },
      cancelText: t('继续编辑','Keep editing'),
      onCancel() { checkingClose.current = false; if (quit) send('exit', false) },
      onOk() {
        checkingClose.current = false
        if (tab) remove(tab)
        else send('exit', true)
      },
    })
  }

  function remove(tab: Tab) {
    const next = tabs.filter(other => tab !== other)
    const adjacent = next[Math.min(tabs.indexOf(tab), next.length - 1)]
    if (keyOf(tab) === active) setActive(adjacent ? keyOf(adjacent) : '')
    setTabs(next)
  }

  function star(id: string) {
    const liked = prefs.favorites.includes(id)
    patch({favorites: toggle(prefs.favorites, id)})
    void message.success(liked ? t('已取消收藏', 'Removed from favorites') : t('已加入收藏', 'Added to favorites'), 1)
  }

  function setLanguage(next: Language) {
    if (lang === next) return
    patch({language: next})
    if (current && byId.get(current.id)?.label[next]) navigate({...current, lang: next})
    else if (current || (typeof section === 'number' && !entries.some(e => e.group === section && e.label[next]))) home()
  }

  function keydown(event: KeyboardEvent) {
    if (modal || checkingClose.current || event.isComposing || event.defaultPrevented) return
    const command = isMac ? event.metaKey : event.ctrlKey
    const target = event.target as Element
    if (current?.id === 'photocraft' && target?.ownerDocument !== document &&
        (!command || ['d', ','].includes(event.key.toLowerCase()))) return
    const typing = !!target?.closest?.('input,textarea,select,[contenteditable],dialog')
    if ((command && event.key.toLowerCase() === 'k') || (!command && !event.altKey && !typing && event.key === '/')) {
      event.preventDefault()
      event.stopPropagation()
      searchBox.current?.focus({cursor:'all'})
    } else if (command && event.key === ',') {
      event.preventDefault()
      setModal('settings')
    } else if (command && event.key.toLowerCase() === 'd' && current) {
      event.preventDefault()
      star(current.id)
    } else if (command && event.key === '0') {
      event.preventDefault()
      setActive('')
    } else if (command && event.key.toLowerCase() === 'w' && current) {
      event.preventDefault()
      confirmClose(current)
    }
  }

  useEffect(() => {
    document.addEventListener('keydown', keydown, true)
    return () => document.removeEventListener('keydown', keydown, true)
  })
  useEffect(() => {
    document.documentElement.lang = lang ? 'en' : 'zh-CN'
    document.title = lang ? 'Little Workshop' : '小件工坊'
    try { persist(prefs) } catch { void message.warning(t('设置未能保存','Settings could not be saved')) }
  }, [prefs])
  useEffect(() => {
    const node = strip.current?.querySelector('[aria-selected="true"]')
    node?.scrollIntoView({block:'nearest', inline:'nearest'})
  }, [active, tabs.length])
  const hasEditor = tabs.some(tab => tab.id === 'photocraft')
  useEffect(() => { send('editor', hasEditor) }, [hasEditor])
  useEffect(() => {
    function nativeEvent(event: Event) {
      const data = (event as CustomEvent).detail
      if (data === 'downloaded') void message.success(t('已保存到下载文件夹','Saved to Downloads'))
      if (data === 'download-error') void message.error(t('无法保存，请检查下载文件夹和磁盘空间。','Could not save. Check your Downloads folder and disk space.'))
      if (data === 'preferences-error') void message.warning(t('无法保存本机设置','Could not save settings'))
      if (data === 'website-error') void message.error(t('无法打开官网','Could not open the website'))
      if (data === 'folder-error') void message.error(t('无法打开下载文件夹','Could not open Downloads'))
      if (data === 'search') searchBox.current?.focus({cursor: 'all'})
      if (data === 'settings') setModal('settings')
      if (data === 'home') home()
      if (data === 'request-exit') confirmClose()
      if (data === 'close' && current) confirmClose(current)
    }
    window.addEventListener('workshop', nativeEvent)
    return () => window.removeEventListener('workshop', nativeEvent)
  })

  const links = [
    {id:'home', name:t('工具箱','Tools'), icon:<AppstoreOutlined />},
    {id:'favorites', name:t('我的收藏','Favorites'), icon:<StarOutlined />},
    {id:'recent', name:t('最近使用','Recent'), icon:<ClockCircleOutlined />},
    {id:'games', name:t('小游戏','Arcade'), icon:<Glyph name="game" />},
  ] as const
  const about = (id: string) => { setModal(null); open(id) }
  const compact = prefs.compact
  const toggleNav = t(compact ? '展开侧栏' : '收起侧栏',compact ? 'Expand sidebar' : 'Collapse sidebar')
  const counts = new Map(groups.map(g => [g.id, entries.filter(e => e.group === g.id && e.label[lang]).length]))
  const searchText = t('搜索工具或小游戏','Search tools and games')
  const folderText = t('打开下载文件夹','Open Downloads')
  return <div className={'shell' + (compact ? ' compact' : '')}>
    <a className="skip" href="#content">{t('跳至内容', 'Skip to content')}</a>
    <aside className="sidebar">
      <button className="brand" aria-label={t('小件工坊首页','Little Workshop home')} onClick={() => home()}>
        <span className="mark" aria-hidden="true"><i /></span>
        <span className="nav-label">{t('小件工坊', 'Little Workshop')}</span>
      </button>
      <nav className="top-nav" aria-label={t('主导航', 'Main')}>
        {links.map(link => {
          const chosen = link.id === 'games' ? isPlaying : !active && !query.trim() && section === link.id
          return <button key={link.id} className="nav-item" title={link.name} aria-label={link.name}
            aria-current={chosen ? 'page' : undefined} onClick={() => link.id === 'games' ? open('games') : home(link.id)}>
            {link.icon}<span className="nav-label">{link.name}</span>
            {link.id === 'favorites' && prefs.favorites.length > 0 && <span className="nav-count">{available(prefs.favorites, lang).length}</span>}
          </button>
        })}
      </nav>
      <div className="category-label">{t('工具分类','Categories')}</div>
      <nav className="categories" aria-label={t('工具分类','Categories')}>
        {groups.filter(g => counts.get(g.id)).map(group => <button key={group.id}
          aria-current={(current ? byId.get(current.id)?.group === group.id : section === group.id && !query) ? 'page' : undefined}
          onClick={() => home(group.id)} className="nav-item" title={group.label[lang]} aria-label={group.label[lang]}>
          <Glyph name={group.icon} /><span className="nav-label">{group.label[lang]}</span>
          <span className="nav-count">{counts.get(group.id)}</span>
        </button>)}
      </nav>
      <div className="sidebar-end">
        <button className="nav-item" aria-label={t('设置','Settings')} title={t('设置','Settings')} onClick={() => setModal('settings')}>
          <SettingOutlined/><span className="nav-label">{t('设置','Settings')}</span>
          <span className="nav-count version">v{APP_VERSION}</span>
        </button>
      </div>
    </aside>
    <div className="work">
      <header className="toolbar">
        <Button aria-label={toggleNav} title={toggleNav} type="text" icon={compact ? <MenuUnfoldOutlined/> : <MenuFoldOutlined/>}
          onClick={() => patch({compact: !compact})} />
        <Input className="find" ref={searchBox} aria-label={searchText} placeholder={searchText}
          prefix={<SearchOutlined />} suffix={<kbd>{shortcut}</kbd>} allowClear value={active ? '' : query}
          onChange={e => {setActive('');setQuery(e.target.value);scroller.current?.scrollTo(0, 0)}}
          onKeyDown={e => {
            if (e.nativeEvent.isComposing) return
            if (e.key === 'Enter' && query && !active) {
              const first = search(query, lang)[0]
              if (first) { open(first.id); searchBox.current?.blur() }
            }
            if (e.key === 'Escape') {setQuery('');searchBox.current?.blur()}
          }} />
        <div className="utilities">
          {current && <Button type="text" className={prefs.favorites.includes(current.id) ? 'liked' : ''}
            title={prefs.favorites.includes(current.id) ? t('取消收藏', 'Unfavorite') : t('收藏', 'Favorite')}
            aria-label={t('切换收藏','Toggle favorite')} aria-pressed={prefs.favorites.includes(current.id)}
            icon={prefs.favorites.includes(current.id) ? <StarFilled/> : <StarOutlined/>} onClick={() => star(current.id)} />}
          {window.ipc && <Button title={folderText} aria-label={folderText} type="text" icon={<FolderOpenOutlined/>} onClick={() => send('downloads')} />}
          <Dropdown trigger={['click']} menu={{items: ['简体中文','English'].map((label, i) => ({
            key:String(i), label, icon:i === lang ? <CheckOutlined/> : <span style={{width:14}} />,
          })), onClick: item => setLanguage(Number(item.key) as Language)}}>
            <Button className="language" type="text" aria-label={t('语言','Language')} icon={<GlobalOutlined/>}>
              {t('中文','EN')} <DownOutlined className="chevron"/>
            </Button>
          </Dropdown>
        </div>
      </header>
      {tabs.length > 0 && <div className="tabs" role="tablist" aria-label={t('已打开','Open tabs')} ref={strip}>
        <button className="home-tab" role="tab" aria-selected={!active} onClick={() => setActive('')} title={t('返回目录','Library')}>
          <HomeOutlined/>{t('目录','Library')}
        </button>
        {tabs.map(tab => {
          const item = byId.get(tab.id)!
          const name = item.label[tab.lang]!
          return <div className="tab" key={keyOf(tab)} data-current={active === keyOf(tab)}>
            <button role="tab" aria-selected={active === keyOf(tab)} onClick={() => activate(tab)} title={name}>
              <Glyph name={item.icon} /><span>{name}</span>
            </button>
            <button className="close" onClick={() => confirmClose(tab)} aria-label={t('关闭 ','Close ') + name} title={t('关闭','Close')}><CloseOutlined/></button>
          </div>
        })}
      </div>}
      <main id="content" tabIndex={-1}>
        <div className="scroller" ref={scroller} hidden={!!active}>
          <Library {...{prefs,patch,section,query,open,star}} home={() => home()} />
        </div>
        {tabs.map(tab => <Panel key={keyOf(tab)} tab={tab} active={keyOf(tab) === active} navigate={navigate} onKey={keydown} />)}
      </main>
    </div>
    <Modal className="settings" title={modal === 'credits' ? t('开源许可','Open source licenses') : t('设置','Settings')}
      open={!!modal} onCancel={() => setModal(null)} footer={null} width={modal === 'credits' ? 740 : 480} destroyOnHidden>
      {modal === 'credits' ? <iframe className="licenses" src="./licenses.txt" title={t('开源许可','Open source licenses')} /> : <>
        <div className="about"><img src="./favicon.png" alt="" width={46} height={46}/><div>
          <strong>{t('小件工坊','Little Workshop')}</strong><span>{t('桌面版','Desktop')} {APP_VERSION} · {isMac ? 'macOS' : window.workshopPlatform === 'windows' ? 'Windows' : 'Linux'}</span>
        </div></div>
        {window.ipc && <div className="setting-row"><span>{t('下载和版本信息','Downloads and versions')}</span>
          <Button size="small" onClick={() => send('website')}>{t('打开官网','Visit website')}</Button></div>}
        <div className="setting-row"><label htmlFor="remember">{t('记录最近使用的工具和游戏','Remember recent tools and games')}</label>
          <Switch id="remember" checked={prefs.trackRecent} onChange={value => patch({trackRecent:value, recent: value ? prefs.recent : []})}/></div>
        <p>{t('仅在这台电脑上保存收藏、偏好和最近 20 项名称。关闭记录会清空历史。','Favorites, settings and up to 20 recent names stay on this computer. Turning history off clears it.')}</p>
        <p>{t('工具和游戏随应用安装。在线试衣需确认上传两张图片，读取公开仓库会访问 GitHub，视频翻译需要另行启动 VideoLingo。','Tools and games are bundled. Online fitting requires your approval to upload two images. Public repository import contacts GitHub. Video translation requires VideoLingo.')}</p>
        <div className="setting-row"><span>{t('搜索','Search')}</span><kbd>{shortcut}</kbd></div>
        <div className="setting-row"><span>{t('收藏当前页面','Favorite current page')}</span><kbd>{isMac ? '⌘ D' : 'Ctrl D'}</kbd></div>
        <div className="legal">{['about','contact','privacy','terms'].map(id => <Button size="small" type="link" key={id} onClick={() => about(id)}>{byId.get(id)?.label[lang]}</Button>)}
          <Button size="small" type="link" onClick={() => setModal('credits')}>{t('开源许可','Licenses')}</Button>
        </div>
      </>}
    </Modal>
  </div>
}

function Root() {
  const [prefs, setPrefs] = useState(initial)
  const [dark, setDark] = useState(darkQuery.matches)
  const patch = useCallback((data: Partial<Preferences>) => setPrefs(p => ({...p, ...data})), [])
  useEffect(() => {
    const changed = () => setDark(darkQuery.matches)
    darkQuery.addEventListener('change', changed)
    return () => darkQuery.removeEventListener('change', changed)
  }, [])
  return <ConfigProvider locale={prefs.language ? enUS : zhCN} theme={{
    algorithm: dark ? theme.darkAlgorithm : theme.defaultAlgorithm,
    token: {
      colorPrimary: dark ? '#ff8859' : '#c44212',
      colorLink: dark ? '#ff966d' : '#b64014',
      colorText: dark ? '#f2f4f7' : '#23282f', borderRadius: 9,
      fontFamily: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", "Segoe UI", sans-serif',
    },
  }}><App><Workshop prefs={prefs} patch={patch}/></App></ConfigProvider>
}

createRoot(document.getElementById('root')!).render(<Root/>)
