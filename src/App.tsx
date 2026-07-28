import {
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Check,
  ChevronRight,
  CirclePlus,
  Clipboard,
  CloudCog,
  Database,
  Download,
  Flame,
  Gauge,
  GraduationCap,
  HardDriveDownload,
  History,
  Home,
  LibraryBig,
  LockKeyhole,
  Menu,
  MessageSquareText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Target,
  TimerReset,
  Upload,
  X,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import type { DashboardData, Health, Mode, Session, Topic } from './types'

type Page = 'today' | 'map' | 'practice' | 'logs' | 'safety'

const modeLabels: Record<Mode, string> = {
  learn: '学习',
  recall: '闭卷',
  interview: '面试',
  review: '复习',
}

const moduleDescriptions: Record<string, string> = {
  RAG: '检索、排序与生成链路',
  'LLM 基础': '模型原理与评估方法',
  Agent: '规划、工具与记忆',
  Backend: '稳定、高效的工程底座',
  系统设计: '从组件走向完整系统',
}

const sampleRecord = {
  version: '1.0',
  date: new Date().toISOString().slice(0, 10),
  mode: 'interview',
  topic: {
    name: 'Reranker',
    module: 'RAG',
    importance: 5,
    masteryBefore: 1,
    masteryAfter: 2,
  },
  session: {
    durationMinutes: 25,
    summary: '理解了两阶段检索中 Reranker 的作用。',
    mastered: ['能解释为什么只靠向量召回不够'],
    weakPoints: ['Cross-Encoder 的延迟优化'],
    nextTopic: 'Reranker 的线上评估',
  },
  review: { nextReviewAt: '' },
}

function parseRecord(value: string) {
  const normalized = value
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .replace(/^<learning_record>\s*/i, '')
    .replace(/\s*<\/learning_record>$/i, '')
    .trim()
  return JSON.parse(normalized)
}

function formatDate(value?: string) {
  if (!value) return '尚未学习'
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
  }).format(date)
}

function dayLabel(value: string) {
  const date = new Date(`${value.slice(0, 10)}T12:00:00`)
  const today = new Date()
  const yesterday = new Date()
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === today.toDateString()) return '今天'
  if (date.toDateString() === yesterday.toDateString()) return '昨天'
  return formatDate(value)
}

function MasteryDots({ value, compact = false }: { value: number; compact?: boolean }) {
  return (
    <span className={`mastery-dots ${compact ? 'compact' : ''}`} aria-label={`掌握度 ${value} 级`}>
      {Array.from({ length: 5 }, (_, index) => (
        <i key={index} className={index < value ? 'active' : ''} />
      ))}
    </span>
  )
}

function Ring({
  value,
  label,
  size = 'large',
}: {
  value: number
  label: string
  size?: 'small' | 'large'
}) {
  return (
    <div
      className={`progress-ring ${size}`}
      style={{ '--progress': `${Math.max(3, value)}%` } as React.CSSProperties}
      aria-label={`${label} ${value}%`}
    >
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

function Modal({
  title,
  subtitle,
  children,
  onClose,
}: {
  title: string
  subtitle?: string
  children: React.ReactNode
  onClose: () => void
}) {
  useEffect(() => {
    const close = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [onClose])

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={onClose}>
      <section
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <p className="eyebrow">学习结算</p>
            <h2 id="modal-title">{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button className="icon-button" onClick={onClose} aria-label="关闭">
            <X size={20} />
          </button>
        </header>
        {children}
      </section>
    </div>
  )
}

function App() {
  const [page, setPage] = useState<Page>('today')
  const [data, setData] = useState<DashboardData | null>(null)
  const [sessions, setSessions] = useState<Session[]>([])
  const [health, setHealth] = useState<Health | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const [recordModal, setRecordModal] = useState(false)
  const [topicModal, setTopicModal] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)

  const refresh = useCallback(async () => {
    try {
      setError('')
      const [dashboard, sessionData, healthData] = await Promise.all([
        api.dashboard(),
        api.sessions(),
        api.health(),
      ])
      setData(dashboard)
      setSessions(sessionData)
      setHealth(healthData)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法读取学习数据')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timer)
  }, [toast])

  const navigate = (next: Page) => {
    setPage(next)
    setMenuOpen(false)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  if (loading) {
    return (
      <main className="loading-screen">
        <div className="loading-mark"><BrainCircuit /></div>
        <p>正在打开你的学习档案...</p>
      </main>
    )
  }

  if (!data || error) {
    return (
      <main className="error-screen">
        <div className="loading-mark danger"><Database /></div>
        <h1>暂时读不到学习档案</h1>
        <p>{error || '请确认本地服务已经启动。'}</p>
        <button className="primary-button" onClick={() => void refresh()}>
          <RefreshCw size={17} /> 重新连接
        </button>
      </main>
    )
  }

  return (
    <div className="app-shell">
      <Sidebar
        active={page}
        open={menuOpen}
        onNavigate={navigate}
        onImport={() => setRecordModal(true)}
      />
      <main className="main-panel">
        <MobileHeader
          onMenu={() => setMenuOpen((current) => !current)}
          onImport={() => setRecordModal(true)}
        />
        {page === 'today' && (
          <TodayPage
            data={data}
            onNavigate={navigate}
            onImport={() => setRecordModal(true)}
          />
        )}
        {page === 'map' && (
          <MapPage
            topics={data.topics}
            onAdd={() => setTopicModal(true)}
            onUpdate={async (topic, mastery) => {
              await api.updateTopic(topic.id, { mastery })
              setToast(`${topic.name} 已更新为 Lv${mastery}`)
              await refresh()
            }}
          />
        )}
        {page === 'practice' && (
          <PracticePage topics={data.topics} onImport={() => setRecordModal(true)} setToast={setToast} />
        )}
        {page === 'logs' && <LogsPage sessions={sessions} />}
        {page === 'safety' && (
          <SafetyPage health={health} refresh={refresh} setToast={setToast} />
        )}
      </main>

      {recordModal && (
        <RecordModal
          onClose={() => setRecordModal(false)}
          onSaved={async (xp) => {
            setRecordModal(false)
            setToast(`学习记录已保存，获得 ${xp} XP`)
            await refresh()
          }}
        />
      )}
      {topicModal && (
        <TopicModal
          modules={[...new Set(data.topics.map((topic) => topic.module))]}
          onClose={() => setTopicModal(false)}
          onSaved={async () => {
            setTopicModal(false)
            setToast('知识点已加入地图')
            await refresh()
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Check size={17} /> {toast}
        </div>
      )}
    </div>
  )
}

function Sidebar({
  active,
  open,
  onNavigate,
  onImport,
}: {
  active: Page
  open: boolean
  onNavigate: (page: Page) => void
  onImport: () => void
}) {
  const items: Array<{ id: Page; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: '今日学习', icon: <Home size={19} /> },
    { id: 'map', label: '知识地图', icon: <LibraryBig size={19} /> },
    { id: 'practice', label: '面试训练', icon: <MessageSquareText size={19} /> },
    { id: 'logs', label: '学习日志', icon: <History size={19} /> },
  ]
  return (
    <>
      {open && <button className="sidebar-scrim" onClick={() => onNavigate(active)} aria-label="关闭导航" />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <button className="brand" onClick={() => onNavigate('today')}>
          <span className="brand-mark">砺</span>
          <span>
            <strong>砺答</strong>
            <small>INTERVIEW COPILOT</small>
          </span>
        </button>
        <nav aria-label="主要导航">
          <p className="nav-label">学习空间</p>
          {items.map((item) => (
            <button
              key={item.id}
              className={active === item.id ? 'active' : ''}
              onClick={() => onNavigate(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
              {active === item.id && <i />}
            </button>
          ))}
          <p className="nav-label secondary">系统</p>
          <button
            className={active === 'safety' ? 'active' : ''}
            onClick={() => onNavigate('safety')}
          >
            <ShieldCheck size={19} />
            <span>数据保险箱</span>
            {active === 'safety' && <i />}
          </button>
        </nav>
        <div className="sidebar-foot">
          <div className="local-badge">
            <span><LockKeyhole size={14} /></span>
            <div>
              <strong>本地安全存储</strong>
              <small>数据库与备份均在此电脑</small>
            </div>
          </div>
          <button className="sidebar-action" onClick={onImport}>
            <Sparkles size={17} /> 导入今日结算
          </button>
        </div>
      </aside>
    </>
  )
}

function MobileHeader({ onMenu, onImport }: { onMenu: () => void; onImport: () => void }) {
  return (
    <header className="mobile-header">
      <button className="icon-button" onClick={onMenu} aria-label="打开导航"><Menu /></button>
      <div className="mini-brand"><span>砺</span><strong>砺答</strong></div>
      <button className="icon-button accent" onClick={onImport} aria-label="导入学习结算"><CirclePlus /></button>
    </header>
  )
}

function TodayPage({
  data,
  onNavigate,
  onImport,
}: {
  data: DashboardData
  onNavigate: (page: Page) => void
  onImport: () => void
}) {
  const completedToday = data.recentSessions.filter(
    (session) => session.sessionDate === new Date().toISOString().slice(0, 10),
  ).length
  const readinessDelta = Math.max(1, Math.round(data.metrics.weeklySessions / 2))
  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long' })
    .format(new Date())
    .toUpperCase()

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">{weekday} · 今日作战室</p>
          <h1>把不会，练成会。</h1>
          <p>今天只做三件高回报的事，完成一次真实的能力升级。</p>
        </div>
        <button className="primary-button" onClick={onImport}>
          <Sparkles size={17} /> 导入学习结算
        </button>
      </header>

      <section className="hero-grid">
        <article className="readiness-card">
          <div className="card-topline">
            <span><Gauge size={17} /> 面试准备度</span>
            <small>本周 +{readinessDelta}%</small>
          </div>
          <div className="readiness-body">
            <Ring value={data.metrics.readiness} label="READY" />
            <div>
              <p className="eyebrow">CURRENT LEVEL</p>
              <h2>{data.metrics.readiness >= 70 ? '稳步冲刺中' : '知识筑基期'}</h2>
              <p>
                已有 <strong>{data.metrics.masteredTopics}</strong> 个知识点达到可应对追问水平，
                还有 <strong>{data.metrics.dueReviews}</strong> 个等待巩固。
              </p>
              <button className="text-button" onClick={() => onNavigate('map')}>
                查看能力地图 <ArrowRight size={15} />
              </button>
            </div>
          </div>
        </article>
        <div className="metric-stack">
          <article className="metric-card warm">
            <span className="metric-icon"><Flame size={21} /></span>
            <div><strong>{data.metrics.streak}</strong><small>连续学习天</small></div>
            <p>保持节奏，比偶尔猛冲更重要。</p>
          </article>
          <article className="metric-card ink">
            <span className="metric-icon"><Zap size={21} /></span>
            <div><strong>{data.metrics.totalXp}</strong><small>累计能力值</small></div>
            <p>每次有效作答，都会留下证据。</p>
          </article>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <div>
            <p className="eyebrow">TODAY'S THREE</p>
            <h2>今天的三个落点</h2>
          </div>
          <span className="completion-label">{completedToday}/3 已完成</span>
        </div>
        <div className="task-grid">
          {data.todayTasks.map((task, index) => (
            <article className="task-card" key={task.id}>
              <div className="task-index">0{index + 1}</div>
              <div className="task-type">
                {task.type === 'review' ? <TimerReset size={16} /> : <BookOpen size={16} />}
                {task.eyebrow}
              </div>
              <h3>{task.title}</h3>
              <p>{task.module} · 预计 {task.minutes} 分钟</p>
              <div className="task-foot">
                <MasteryDots value={Number(task.mastery)} compact />
                <button onClick={() => onNavigate(task.type === 'review' ? 'practice' : 'map')}>
                  开始 <ChevronRight size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="lower-grid">
        <article className="week-card">
          <div className="section-heading compact">
            <div>
              <p className="eyebrow">THIS WEEK</p>
              <h2>本周节奏</h2>
            </div>
            <span>{data.metrics.weeklyMinutes} 分钟</span>
          </div>
          <WeekBars sessions={data.recentSessions} />
          <p className="week-note">
            <Target size={16} />
            本周已完成 {data.metrics.weeklySessions} 次有效学习。下一次只需 15 分钟。
          </p>
        </article>
        <article className="recent-card">
          <div className="section-heading compact">
            <div>
              <p className="eyebrow">RECENT WINS</p>
              <h2>最近的升级</h2>
            </div>
            <button className="text-button" onClick={() => onNavigate('logs')}>全部记录</button>
          </div>
          <div className="recent-list">
            {data.recentSessions.length ? data.recentSessions.slice(0, 3).map((session) => (
              <div key={session.id}>
                <span className="recent-dot"><Check size={13} /></span>
                <div><strong>{session.topicName}</strong><p>{session.summary}</p></div>
                <small>+{session.xp} XP</small>
              </div>
            )) : (
              <div className="empty-inline">
                <BookOpen size={18} /><p>完成第一次学习后，升级会出现在这里。</p>
              </div>
            )}
          </div>
        </article>
      </section>
    </div>
  )
}

function WeekBars({ sessions }: { sessions: Session[] }) {
  const days = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date()
    date.setDate(date.getDate() - (6 - offset))
    const key = date.toISOString().slice(0, 10)
    const minutes = sessions
      .filter((session) => session.sessionDate === key)
      .reduce((sum, session) => sum + session.durationMinutes, 0)
    return {
      key,
      label: ['日', '一', '二', '三', '四', '五', '六'][date.getDay()],
      minutes,
    }
  })
  const max = Math.max(...days.map((day) => day.minutes), 35)
  return (
    <div className="week-bars" aria-label="近七天学习时长">
      {days.map((day) => (
        <div key={day.key}>
          <span className="bar-track">
            <i style={{ height: `${Math.max(day.minutes ? 12 : 3, (day.minutes / max) * 100)}%` }} />
          </span>
          <small>{day.label}</small>
        </div>
      ))}
    </div>
  )
}

function MapPage({
  topics,
  onAdd,
  onUpdate,
}: {
  topics: Topic[]
  onAdd: () => void
  onUpdate: (topic: Topic, mastery: number) => Promise<void>
}) {
  const [query, setQuery] = useState('')
  const [selectedModule, setSelectedModule] = useState('全部')
  const modules = ['全部', ...new Set(topics.map((topic) => topic.module))]
  const visible = topics.filter(
    (topic) =>
      (selectedModule === '全部' || topic.module === selectedModule) &&
      `${topic.name}${topic.module}`.toLowerCase().includes(query.toLowerCase()),
  )
  const groups = [...new Set(visible.map((topic) => topic.module))].map((module) => ({
    module,
    topics: visible.filter((topic) => topic.module === module),
  }))

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">KNOWLEDGE ATLAS</p>
          <h1>你的知识版图</h1>
          <p>掌握度来自真实回答，不来自“我好像看懂了”。</p>
        </div>
        <button className="primary-button" onClick={onAdd}><CirclePlus size={17} /> 添加知识点</button>
      </header>
      <section className="map-summary">
        <div><BrainCircuit /><span><strong>{topics.length}</strong><small>知识节点</small></span></div>
        <div><GraduationCap /><span><strong>{topics.filter((topic) => topic.mastery >= 4).length}</strong><small>可应对追问</small></span></div>
        <div><TimerReset /><span><strong>{topics.filter((topic) => topic.nextReviewAt && topic.nextReviewAt <= new Date().toISOString().slice(0, 10)).length}</strong><small>等待复习</small></span></div>
      </section>
      <div className="map-toolbar">
        <label className="search-box"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索知识点" /></label>
        <div className="filter-tabs">
          {modules.map((module) => (
            <button key={module} className={selectedModule === module ? 'active' : ''} onClick={() => setSelectedModule(module)}>{module}</button>
          ))}
        </div>
      </div>
      <div className="module-grid">
        {groups.map((group) => {
          const progress = Math.round(
            group.topics.reduce((sum, topic) => sum + topic.mastery, 0) /
              Math.max(group.topics.length * 5, 1) *
              100,
          )
          return (
            <article className="module-card" key={group.module}>
              <header>
                <div className="module-symbol">{group.module.slice(0, 1)}</div>
                <div><h2>{group.module}</h2><p>{moduleDescriptions[group.module] || '持续构建你的知识系统'}</p></div>
                <Ring value={progress} label="" size="small" />
              </header>
              <div className="topic-list">
                {group.topics.map((topic) => (
                  <div className="topic-row" key={topic.id}>
                    <div className="topic-main">
                      <span className={`topic-status lv-${topic.mastery}`} />
                      <div><strong>{topic.name}</strong><small>上次 {formatDate(topic.lastStudiedAt)} · Lv{topic.mastery}</small></div>
                    </div>
                    <MasteryDots value={topic.mastery} compact />
                    <select
                      value={topic.mastery}
                      aria-label={`调整 ${topic.name} 的掌握度`}
                      onChange={(event) => void onUpdate(topic, Number(event.target.value))}
                    >
                      {[0, 1, 2, 3, 4, 5].map((level) => <option value={level} key={level}>Lv{level}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}

function PracticePage({
  topics,
  onImport,
  setToast,
}: {
  topics: Topic[]
  onImport: () => void
  setToast: (message: string) => void
}) {
  const [topicId, setTopicId] = useState(topics[0]?.id || '')
  const [mode, setMode] = useState<Mode>('interview')
  const topic = topics.find((item) => item.id === topicId)
  const prompt = topic
    ? `使用 $interview-copilot，以${modeLabels[mode]}模式训练我「${topic.module} / ${topic.name}」。先不要给答案；一次只问一个问题，根据我的回答继续追问。结束后输出可导入砺答网页的 <learning_record> JSON。`
    : ''
  const copyPrompt = async () => {
    await navigator.clipboard.writeText(prompt)
    setToast('训练提示词已复制')
  }

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">INTERVIEW STUDIO</p>
          <h1>把知识说出口。</h1>
          <p>先作答，再得到反馈。这里训练的是可迁移的表达能力。</p>
        </div>
      </header>
      <section className="studio-grid">
        <article className="studio-control">
          <div className="studio-step"><span>01</span><div><h2>选择训练目标</h2><p>一次只练透一个知识点。</p></div></div>
          <label>
            <span>知识点</span>
            <select value={topicId} onChange={(event) => setTopicId(event.target.value)}>
              {topics.map((item) => <option key={item.id} value={item.id}>{item.module} / {item.name}</option>)}
            </select>
          </label>
          <div className="mode-picker">
            {(Object.keys(modeLabels) as Mode[]).map((item) => (
              <button key={item} className={mode === item ? 'active' : ''} onClick={() => setMode(item)}>
                {item === 'learn' && <BookOpen />}
                {item === 'recall' && <BrainCircuit />}
                {item === 'interview' && <MessageSquareText />}
                {item === 'review' && <TimerReset />}
                <strong>{modeLabels[item]}</strong>
                <small>{item === 'learn' ? '建立理解' : item === 'recall' ? '主动回忆' : item === 'interview' ? '追问表达' : '加固记忆'}</small>
              </button>
            ))}
          </div>
          <div className="prompt-box">
            <div><span><Clipboard size={16} /> 教练提示词</span><button onClick={copyPrompt}>复制</button></div>
            <p>{prompt}</p>
          </div>
          <button className="primary-button wide" onClick={copyPrompt}><Sparkles size={17} /> 复制并开始训练</button>
        </article>
        <aside className="studio-aside">
          <div className="live-topic">
            <p className="eyebrow">TODAY'S FOCUS</p>
            <h2>{topic?.name || '选择知识点'}</h2>
            <p>{topic?.module}</p>
            <div className="topic-orbit">
              <span>Lv{topic?.mastery ?? 0}</span>
              <i /><i /><i />
            </div>
            <MasteryDots value={topic?.mastery ?? 0} />
          </div>
          <div className="training-rules">
            <h3>训练规则</h3>
            <p><span>1</span>先独立作答，不偷看答案</p>
            <p><span>2</span>至少承受一次面试官追问</p>
            <p><span>3</span>用工程案例证明你真的做过</p>
          </div>
          <button className="ghost-button wide" onClick={onImport}><Upload size={17} /> 训练结束，导入结算单</button>
        </aside>
      </section>
    </div>
  )
}

function LogsPage({ sessions }: { sessions: Session[] }) {
  const [filter, setFilter] = useState('全部')
  const modules = ['全部', ...new Set(sessions.map((session) => session.module))]
  const visible = filter === '全部' ? sessions : sessions.filter((session) => session.module === filter)
  const grouped = visible.reduce<Record<string, Session[]>>((result, session) => {
    ;(result[session.sessionDate] ||= []).push(session)
    return result
  }, {})

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">LEARNING LEDGER</p>
          <h1>每一步，都算数。</h1>
          <p>不是记录“看过什么”，而是记录“现在能做到什么”。</p>
        </div>
      </header>
      <div className="filter-tabs log-filter">
        {modules.map((module) => <button key={module} className={filter === module ? 'active' : ''} onClick={() => setFilter(module)}>{module}</button>)}
      </div>
      {visible.length ? (
        <div className="timeline">
          {Object.entries(grouped).map(([date, items]) => (
            <section key={date}>
              <div className="timeline-date"><strong>{dayLabel(date)}</strong><span>{date}</span></div>
              <div className="timeline-items">
                {items.map((session) => (
                  <article key={session.id}>
                    <div className={`timeline-icon ${session.mode}`}>
                      {session.mode === 'interview' ? <MessageSquareText /> : session.mode === 'review' ? <TimerReset /> : <BookOpen />}
                    </div>
                    <div className="timeline-content">
                      <div><span>{session.module}</span><small>{modeLabels[session.mode]} · {session.durationMinutes} 分钟</small></div>
                      <h2>{session.topicName}</h2>
                      <p>{session.summary}</p>
                      {session.mastered.length > 0 && <div className="tag-row">{session.mastered.map((item) => <span key={item}><Check size={12} />{item}</span>)}</div>}
                      {session.weakPoints.length > 0 && <div className="weak-note"><Target size={15} /><span>待加强：{session.weakPoints.join('、')}</span></div>}
                    </div>
                    <div className="xp-ticket">+{session.xp}<small>XP</small></div>
                  </article>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="empty-state"><History /><h2>还没有学习记录</h2><p>完成第一次训练并导入结算单，这里就会长出你的进步轨迹。</p></div>
      )}
    </div>
  )
}

function SafetyPage({
  health,
  refresh,
  setToast,
}: {
  health: Health | null
  refresh: () => Promise<void>
  setToast: (message: string) => void
}) {
  const restoreFile = async (file?: File) => {
    if (!file) return
    const snapshot = JSON.parse(await file.text())
    if (!window.confirm('恢复备份会替换当前学习记录。确定继续吗？')) return
    const result = await api.restore(snapshot)
    setToast(`已恢复 ${result.sessions} 条学习记录`)
    await refresh()
  }
  const createBackup = async () => {
    await api.backup()
    setToast('新的安全快照已创建')
  }

  return (
    <div className="page">
      <header className="page-heading">
        <div>
          <p className="eyebrow">DATA VAULT</p>
          <h1>你的数据，牢牢在手里。</h1>
          <p>数据库、自动快照和完整导出，组成三层保护。</p>
        </div>
      </header>
      <section className="vault-hero">
        <div className="vault-shield"><ShieldCheck /></div>
        <div><p className="eyebrow">SYSTEM STATUS</p><h2>{health?.ok ? '数据完整，保护正常' : '需要检查数据状态'}</h2><p>每次新增或修改记录后，系统都会自动更新安全快照。</p></div>
        <span className={health?.ok ? 'healthy' : 'unhealthy'}>{health?.ok ? '运行正常' : '需要关注'}</span>
      </section>
      <section className="protection-grid">
        <article><span className="protection-icon"><Database /></span><p className="eyebrow">PRIMARY</p><h2>SQLite 主数据库</h2><p>事务写入与完整性校验，关闭浏览器也不会丢失。</p><code>{health?.database}</code></article>
        <article><span className="protection-icon"><HardDriveDownload /></span><p className="eyebrow">AUTOMATIC</p><h2>30 天滚动快照</h2><p>每次变更更新最新备份，同时保留每日版本。</p><code>{health?.latestBackup}</code></article>
        <article><span className="protection-icon"><CloudCog /></span><p className="eyebrow">PORTABLE</p><h2>完整导出</h2><p>下载一份通用 JSON，可以复制到移动硬盘或云盘。</p><a className="text-button" href="/api/export" download><Download size={15} /> 立即下载</a></article>
      </section>
      <section className="vault-actions">
        <div><h2>维护操作</h2><p>建议每月额外下载一次完整备份。</p></div>
        <div>
          <button className="ghost-button" onClick={createBackup}><HardDriveDownload size={17} /> 创建快照</button>
          <a className="ghost-button" href="/api/export" download><Download size={17} /> 导出全部</a>
          <label className="ghost-button file-button"><ArchiveRestore size={17} /> 恢复备份<input type="file" accept=".json,application/json" onChange={(event) => void restoreFile(event.target.files?.[0])} /></label>
        </div>
      </section>
    </div>
  )
}

function RecordModal({
  onClose,
  onSaved,
}: {
  onClose: () => void
  onSaved: (xp: number) => Promise<void>
}) {
  const [value, setValue] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const importRecord = async () => {
    try {
      setSaving(true)
      setError('')
      const result = await api.importSkillRecord(parseRecord(value))
      await onSaved(result.xp)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '无法识别这份结算单')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal title="导入学习结算单" subtitle="粘贴 Interview Copilot 在训练结束时生成的 JSON。" onClose={onClose}>
      <div className="modal-body">
        <div className="format-tip"><Sparkles size={17} /><p>支持纯 JSON、Markdown 代码块或 <code>&lt;learning_record&gt;</code> 包裹格式。</p></div>
        <textarea value={value} onChange={(event) => setValue(event.target.value)} placeholder={'在这里粘贴学习结算单…'} />
        {error && <p className="form-error">{error}</p>}
        <div className="modal-actions">
          <button className="text-button" onClick={() => setValue(JSON.stringify(sampleRecord, null, 2))}>填入示例</button>
          <div><button className="ghost-button" onClick={onClose}>取消</button><button className="primary-button" disabled={!value.trim() || saving} onClick={() => void importRecord()}>{saving ? '保存中…' : '确认导入'}</button></div>
        </div>
      </div>
    </Modal>
  )
}

function TopicModal({
  modules,
  onClose,
  onSaved,
}: {
  modules: string[]
  onClose: () => void
  onSaved: () => Promise<void>
}) {
  const [name, setName] = useState('')
  const [module, setModule] = useState(modules[0] || '其他')
  const [importance, setImportance] = useState(3)
  const save = async () => {
    await api.createTopic({ name, module, mastery: 0, importance })
    await onSaved()
  }
  return (
    <Modal title="添加知识点" subtitle="把下一块想攻克的内容放进知识地图。" onClose={onClose}>
      <div className="modal-body form-grid">
        <label><span>知识点名称</span><input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="例如：向量数据库索引" /></label>
        <label><span>所属模块</span><input list="module-options" value={module} onChange={(event) => setModule(event.target.value)} /><datalist id="module-options">{modules.map((item) => <option value={item} key={item} />)}</datalist></label>
        <label><span>面试重要度</span><select value={importance} onChange={(event) => setImportance(Number(event.target.value))}>{[1, 2, 3, 4, 5].map((item) => <option value={item} key={item}>{'★'.repeat(item)} {item === 5 ? '必须掌握' : item === 4 ? '高频' : item === 3 ? '重要' : '了解'}</option>)}</select></label>
        <div className="modal-actions"><span /><div><button className="ghost-button" onClick={onClose}>取消</button><button className="primary-button" disabled={!name.trim() || !module.trim()} onClick={() => void save()}>添加到地图</button></div></div>
      </div>
    </Modal>
  )
}

export default App
