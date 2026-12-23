import { Button, Empty, Popconfirm, Segmented } from 'antd'
import {
  AppstoreOutlined, BarsOutlined, BookOutlined, ClockCircleOutlined,
  RightOutlined, StarFilled, StarOutlined, ThunderboltOutlined,
} from '@ant-design/icons'
import {
  available, entries, groups, icons, picks, search, type Entry,
  type Preferences, type Section, type View,
} from './model'

export function Glyph({name}: {name: string}) {
  if (name === 'game') return <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 5h10c2.4 0 3.5 1.7 4 5l1 6.1c.5 3.2-2.1 4.1-4 2.3L15.5 16h-7L6 18.4c-1.9 1.8-4.5.9-4-2.3L3 10c.5-3.3 1.6-5 4-5Z"/>
    <path d="M6 10.5h4M8 8.5v4M15 11.5h.1M18 9.5h.1" />
  </svg>
  if (name === 'book' || !icons[name]) return <BookOutlined />
  return <svg className="glyph" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML={{__html: icons[name]}} />
}

type Props = {
  prefs: Preferences
  patch: (data: Partial<Preferences>) => void
  section: Section
  query: string
  open: (id: string) => void
  star: (id: string) => void
  home: () => void
}

export function Library({prefs, patch, section, query, open, star, home}: Props) {
  const lang = prefs.language
  const t = (zh: string, en: string) => lang ? en : zh
  const searched = query.trim().length > 0
  const homeVisible = !searched && section === 'home'
  const results = searched ? search(query, lang)
    : section === 'favorites' ? available(prefs.favorites, lang)
    : section === 'recent' ? available(prefs.recent, lang) : []
  const isCollection = !searched && typeof section === 'number'
  const selectedGroup = groups.find(g => g.id === section)
  const allTools = entries.filter(e => e.kind === 'tool' && e.label[lang])
  const games = entries.filter(e => e.kind === 'game' && e.label[lang])
  const shortcutIds = [...new Set([...prefs.favorites, ...picks])]
  const shortcuts = available(shortcutIds, lang).slice(0, 6)
  const title = searched ? t('搜索结果', 'Search results')
    : section === 'favorites' ? t('我的收藏','Favorites')
    : section === 'recent' ? t('最近使用', 'Recent')
    : homeVisible ? t('常用工具', 'Quick access') : selectedGroup?.label[lang]
  const total = isCollection ? allTools.filter(e => e.group === section).length : results.length

  function collection(id: number) {
    if (id !== 0 && id !== 14) return null
    return <Button type="link" size="small" className="more" onClick={() => open(id === 0 ? 'pdf' : 'ai')}>
      {id === 0 ? t('PDF 使用指南', 'PDF guide') : t('浏览模板', 'Explore templates')} <RightOutlined />
    </Button>
  }

  function renderGrid(items: Entry[], name: string) {
    return <div className={'tool-set ' + prefs.view} data-set={name}>
      {items.map(item => {
        const liked = prefs.favorites.includes(item.id)
        const text = item.label[lang]!
        return <article className="card" key={item.id} data-group={item.group} data-id={item.id}>
          <button className="open-card" onClick={() => open(item.id)} aria-label={text}>
            <span className="tool-icon"><Glyph name={item.icon} /></span>
            <span className="card-words">
              <strong>{text}</strong>
              <span title={item.summary[lang]}>{item.summary[lang]}</span>
            </span>
          </button>
          <button className={'star' + (liked ? ' liked' : '')} aria-pressed={liked}
            title={liked ? t('取消收藏', 'Remove from favorites') : t('收藏', 'Add to favorites')}
            aria-label={(liked ? t('取消收藏 ', 'Unfavorite ') : t('收藏 ', 'Favorite ')) + text}
            onClick={() => star(item.id)}>{liked ? <StarFilled /> : <StarOutlined />}</button>
        </article>
      })}
    </div>
  }

  return <div className="library">
    {homeVisible && <section className="mast">
      <div>
        <h1>{t('手头小事，', 'Small tasks, ')}<span>{t('轻松搞定。','made easy.')}</span></h1>
        <p>{t(`${allTools.length} 个工具，${games.length} 款小游戏。免注册，打开即用。`,
          `${allTools.length} tools and ${games.length} games. No account needed.`)}</p>
      </div>
      <img src="./toolbox.svg" alt="" />
    </section>}
    <div className="catalog-line">
      <h2 aria-live="polite">
        {homeVisible && <ThunderboltOutlined className="bolt" />}
        {!searched && section === 'recent' && <ClockCircleOutlined />}
        {!searched && section === 'favorites' && <StarOutlined />}
        {title} {!homeVisible && <span className="count">{total}</span>}
      </h2>
      <div className="catalog-controls">
        {isCollection && collection(Number(section))}
        {searched && <Button type="text" size="small" onClick={home}>{t('清除搜索','Clear search')}</Button>}
        {!searched && section === 'recent' && prefs.recent.length > 0 && <Popconfirm
          title={t('清空本机的使用记录？','Clear recent items on this device?')} okText={t('清空','Clear')}
          cancelText={t('取消','Cancel')} onConfirm={() => patch({recent: []})}>
          <Button type="text" size="small">{t('清空记录','Clear history')}</Button>
        </Popconfirm>}
        <Segmented<View> className="modes" value={prefs.view} onChange={view => patch({view})}
          options={[
            {value:'grid', icon:<AppstoreOutlined aria-label={t('网格视图','Grid view')} />, title:t('网格视图','Grid view')},
            {value:'list', icon:<BarsOutlined aria-label={t('列表视图','List view')} />, title:t('列表视图','List view')},
          ]} />
      </div>
    </div>
    {homeVisible && renderGrid(shortcuts, 'quick')}
    {homeVisible || isCollection ? groups.filter(g => homeVisible || g.id === section).map(group => {
      const tools = allTools.filter(e => e.group === group.id)
      return tools.length > 0 && <section className="group" key={group.id}>
        {homeVisible && <div className="catalog-line">
          <h2>{group.label[lang]} <span className="count">{tools.length}</span></h2>
          {collection(group.id)}
        </div>}
        {renderGrid(tools, String(group.id))}
      </section>
    }) : results.length ? renderGrid(results, 'results')
      : <div className="empty">
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={
          searched ? t('没有找到匹配项，试试工具名或文件格式。','Try a different tool name or file type.')
          : section === 'favorites' ? t('点工具或游戏旁的星标，就能在这里找到它。','Star a tool or game to keep it here.')
          : prefs.trackRecent ? t('打开过的工具和游戏会出现在这里。','Tools and games you open will appear here.')
          : t('已关闭使用记录，可在设置中重新开启。','History is turned off. You can enable it in settings.')
        } />
        <Button onClick={home}>{t('返回工具箱','Back to tools')}</Button>
      </div>}
  </div>
}
