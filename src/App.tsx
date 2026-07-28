import {
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  BrainCircuit,
  Bot,
  Check,
  ChevronLeft,
  ChevronRight,
  CirclePlus,
  CloudCog,
  Database,
  Download,
  Flag,
  Flame,
  Gauge,
  GraduationCap,
  HardDriveDownload,
  History,
  Home,
  LibraryBig,
  LockKeyhole,
  Lightbulb,
  Menu,
  MessageSquareText,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Swords,
  Target,
  TimerReset,
  Trash2,
  Trophy,
  Upload,
  WandSparkles,
  X,
  Zap,
} from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import type {
  AIStatus,
  Challenge,
  DashboardData,
  Evaluation,
  Health,
  Mode,
  Session,
  Topic,
} from './types'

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
        onStart={() => navigate('practice')}
      />
      <main className="main-panel">
        <MobileHeader
          onMenu={() => setMenuOpen((current) => !current)}
          onStart={() => navigate('practice')}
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
            onDelete={async (topic) => {
              if (!window.confirm(`删除「${topic.name}」及其全部学习记录？此操作不可撤销。`)) return
              await api.deleteTopic(topic.id)
              setToast(`${topic.name} 已删除`)
              await refresh()
            }}
          />
        )}
        {page === 'practice' && (
          <PracticePage
            topics={data.topics}
            onFinished={refresh}
            onNavigate={navigate}
            setToast={setToast}
          />
        )}
        {page === 'logs' && (
          <LogsPage
            sessions={sessions}
            onDelete={async (session) => {
              if (!window.confirm(`删除「${session.topicName}」这次学习记录？`)) return
              await api.deleteSession(session.id)
              setToast('学习记录已删除')
              await refresh()
            }}
          />
        )}
        {page === 'safety' && (
          <SafetyPage
            health={health}
            refresh={refresh}
            setToast={setToast}
            onImport={() => setRecordModal(true)}
          />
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
  onStart,
}: {
  active: Page
  open: boolean
  onNavigate: (page: Page) => void
  onStart: () => void
}) {
  const items: Array<{ id: Page; label: string; icon: React.ReactNode }> = [
    { id: 'today', label: '今日学习', icon: <Home size={19} /> },
    { id: 'map', label: '知识地图', icon: <LibraryBig size={19} /> },
    { id: 'practice', label: 'AI 闯关', icon: <Swords size={19} /> },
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
          <button className="sidebar-action" onClick={onStart}>
            <Swords size={17} /> 开始 AI 闯关
          </button>
        </div>
      </aside>
    </>
  )
}

function MobileHeader({ onMenu, onStart }: { onMenu: () => void; onStart: () => void }) {
  return (
    <header className="mobile-header">
      <button className="icon-button" onClick={onMenu} aria-label="打开导航"><Menu /></button>
      <div className="mini-brand"><span>砺</span><strong>砺答</strong></div>
      <button className="icon-button accent mobile-start" onClick={onStart} aria-label="开始 AI 闯关"><Swords size={17} /><span>闯关</span></button>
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
        <div className="page-actions">
          <button className="ghost-button" onClick={onImport}>
            <Upload size={16} /> 导入旧结算
          </button>
          <button className="primary-button start-button" onClick={() => onNavigate('practice')}>
            <Swords size={18} /> 开始 AI 闯关
          </button>
        </div>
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
  onDelete,
}: {
  topics: Topic[]
  onAdd: () => void
  onUpdate: (topic: Topic, mastery: number) => Promise<void>
  onDelete: (topic: Topic) => Promise<void>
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
                    <button
                      className="row-delete"
                      onClick={() => void onDelete(topic)}
                      aria-label={`删除 ${topic.name}`}
                      title="删除知识点"
                    >
                      <Trash2 size={14} />
                      <span>删除</span>
                    </button>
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
  onFinished,
  onNavigate,
  setToast,
}: {
  topics: Topic[]
  onFinished: () => Promise<void>
  onNavigate: (page: Page) => void
  setToast: (message: string) => void
}) {
  const [stage, setStage] = useState<'setup' | 'loading' | 'challenge' | 'complete'>('setup')
  const [goal, setGoal] = useState('')
  const [module, setModule] = useState('自定义主题')
  const [difficulty, setDifficulty] = useState<'beginner' | 'interview' | 'deep'>('interview')
  const [questionCount, setQuestionCount] = useState(5)
  const [challenge, setChallenge] = useState<Challenge | null>(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const [answer, setAnswer] = useState('')
  const [answers, setAnswers] = useState<string[]>([])
  const [evaluations, setEvaluations] = useState<Evaluation[]>([])
  const [evaluation, setEvaluation] = useState<Evaluation | null>(null)
  const [showHint, setShowHint] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [aiStatus, setAiStatus] = useState<AIStatus | null>(null)
  const [showConfig, setShowConfig] = useState(false)
  const [baseUrl, setBaseUrl] = useState('https://api.openai.com/v1')
  const [apiKey, setApiKey] = useState('')
  const [model, setModel] = useState('gpt-5-mini')
  const [startedAt, setStartedAt] = useState(Date.now())
  const [result, setResult] = useState<{ average: number; xp: number; masteryBefore: number; masteryAfter: number } | null>(null)

  useEffect(() => {
    api.aiStatus().then((status) => {
      setAiStatus(status)
      setBaseUrl(status.baseUrl)
      setModel(status.model)
    }).catch(() => undefined)
  }, [])

  const selectTopic = (topic: Topic) => {
    setGoal(topic.name)
    setModule(topic.module)
  }

  const startChallenge = async () => {
    try {
      setStage('loading')
      setError('')
      setStartedAt(Date.now())
      const generated = await api.generateChallenge({
        topic: goal.trim(),
        module,
        difficulty,
        questionCount,
      })
      setChallenge(generated)
      setCurrentIndex(0)
      setAnswers([])
      setEvaluations([])
      setEvaluation(null)
      setAnswer('')
      setShowHint(false)
      setStage('challenge')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '暂时无法生成闯关题')
      setStage('setup')
    }
  }

  const submitAnswer = async () => {
    if (!challenge || !answer.trim()) return
    const question = challenge.questions[currentIndex]
    try {
      setBusy(true)
      setError('')
      const checked = await api.evaluateAnswer({
        topic: challenge.topic,
        module: challenge.module,
        difficulty,
        question: question.question,
        goal: question.goal,
        expectedPoints: question.expectedPoints,
        answer: answer.trim(),
      })
      setAnswers((current) => [...current, answer.trim()])
      setEvaluations((current) => [...current, checked])
      setEvaluation(checked)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '暂时无法评价回答')
    } finally {
      setBusy(false)
    }
  }

  const nextQuestion = () => {
    setCurrentIndex((current) => current + 1)
    setAnswer('')
    setEvaluation(null)
    setShowHint(false)
    setError('')
  }

  const finishChallenge = async () => {
    if (!challenge || !evaluations.length) return
    try {
      setBusy(true)
      const average = Math.round(
        evaluations.reduce((sum, item) => sum + item.score, 0) / evaluations.length,
      )
      const existingTopic = topics.find(
        (topic) => topic.name.toLowerCase() === challenge.topic.toLowerCase(),
      )
      const masteryBefore = existingTopic?.mastery ?? 0
      const masteryAfter =
        average >= 85
          ? Math.min(5, masteryBefore + 1)
          : average >= 70
            ? Math.max(masteryBefore, 2)
            : masteryBefore
      const durationMinutes = Math.max(5, Math.round((Date.now() - startedAt) / 60_000))
      const uniqueStrengths = [...new Set(evaluations.flatMap((item) => item.strengths))].slice(0, 5)
      const uniqueGaps = [...new Set(evaluations.flatMap((item) => item.gaps))].slice(0, 5)
      const lastQuestion = challenge.questions[evaluations.length - 1]
      const lastEvaluation = evaluations[evaluations.length - 1]
      const saved = await api.importSkillRecord({
        version: '1.0',
        date: new Date().toISOString().slice(0, 10),
        mode: 'interview',
        topic: {
          name: challenge.topic,
          module: challenge.module,
          importance: difficulty === 'deep' ? 5 : difficulty === 'interview' ? 4 : 3,
          masteryBefore,
          masteryAfter,
        },
        session: {
          durationMinutes,
          summary: `完成 ${evaluations.length} 关挑战，平均得分 ${average}。`,
          mastered: uniqueStrengths,
          weakPoints: uniqueGaps,
          nextTopic: lastEvaluation.followUp || `${challenge.topic} 复习`,
        },
        attempt: {
          question: lastQuestion.question,
          answer: answers[answers.length - 1],
          feedback: lastEvaluation.verdict,
          scores: {
            accuracy: average,
            structure: average,
            engineering: average,
            tradeoff: average,
            credibility: average,
            clarity: average,
          },
        },
      })
      setResult({ average, xp: saved.xp, masteryBefore, masteryAfter })
      await onFinished()
      setStage('complete')
      setToast(`闯关完成，获得 ${saved.xp} XP`)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : '结算失败，请重试')
    } finally {
      setBusy(false)
    }
  }

  const restart = () => {
    setStage('setup')
    setChallenge(null)
    setResult(null)
    setAnswer('')
    setEvaluation(null)
    setAnswers([])
    setEvaluations([])
  }

  const saveConfig = async () => {
    try {
      setBusy(true)
      const status = await api.saveAIConfig({ baseUrl, apiKey, model })
      setAiStatus(status)
      setApiKey('')
      setShowConfig(false)
      setToast('AI 已连接，下一轮将使用个性化出题')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'AI 配置保存失败')
    } finally {
      setBusy(false)
    }
  }

  if (stage === 'loading') {
    return (
      <div className="page challenge-loading">
        <div className="quest-loader">
          <span><WandSparkles /></span>
          <div className="loader-rings"><i /><i /><i /></div>
        </div>
        <p className="eyebrow">AI QUEST FORGE</p>
        <h1>正在锻造你的关卡...</h1>
        <p>根据“{goal}”从基础概念一路排到工程追问。</p>
      </div>
    )
  }

  if (stage === 'complete' && result && challenge) {
    return (
      <div className="page challenge-complete">
        <section className="victory-card">
          <div className="victory-burst"><Trophy /></div>
          <p className="eyebrow">QUEST COMPLETE</p>
          <h1>通关了，进步已落盘。</h1>
          <p>{challenge.title}</p>
          <div className="victory-stats">
            <div><strong>{result.average}</strong><small>平均得分</small></div>
            <div><strong>+{result.xp}</strong><small>能力值</small></div>
            <div><strong>Lv{result.masteryBefore} → Lv{result.masteryAfter}</strong><small>掌握度</small></div>
          </div>
          <div className="victory-actions">
            <button className="ghost-button" onClick={() => onNavigate('logs')}><History size={17} /> 查看学习日志</button>
            <button className="primary-button" onClick={restart}><RotateCcw size={17} /> 再闯一轮</button>
          </div>
        </section>
      </div>
    )
  }

  if (stage === 'challenge' && challenge) {
    const question = challenge.questions[currentIndex]
    const isLast = currentIndex === challenge.questions.length - 1
    const progress = ((currentIndex + (evaluation ? 1 : 0)) / challenge.questions.length) * 100
    return (
      <div className="page quest-page">
        <header className="quest-header">
          <button className="ghost-button" onClick={restart}><ChevronLeft size={16} /> 退出闯关</button>
          <div>
            <p className="eyebrow">{challenge.source === 'ai' ? 'AI 个性关卡' : '本地基础关卡'}</p>
            <h1>{challenge.title}</h1>
          </div>
          <span className="quest-counter">{currentIndex + 1} / {challenge.questions.length}</span>
        </header>
        <div className="quest-progress"><i style={{ width: `${progress}%` }} /></div>
        <div className="quest-track">
          {challenge.questions.map((item, index) => (
            <span key={item.id} className={index < currentIndex || (index === currentIndex && evaluation) ? 'done' : index === currentIndex ? 'active' : ''}>
              {index < currentIndex || (index === currentIndex && evaluation) ? <Check size={13} /> : index + 1}
            </span>
          ))}
        </div>
        <section className="quest-grid">
          <article className="question-card">
            <div className="question-meta"><span><Flag size={15} /> 第 {currentIndex + 1} 关</span><small>{question.goal}</small></div>
            <h2>{question.question}</h2>
            <button className="hint-toggle" onClick={() => setShowHint((current) => !current)}>
              <Lightbulb size={16} /> {showHint ? '收起提示' : '卡住了？给我一点提示'}
            </button>
            {showHint && <div className="hint-box">{question.hint}</div>}
            <label className="answer-box">
              <span>你的回答</span>
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                disabled={Boolean(evaluation)}
                placeholder="先独立作答。可以按“结论 → 原因 → 机制 → 工程例子 → 权衡”组织..."
              />
              <small>{answer.length} 字</small>
            </label>
            {error && <p className="form-error">{error}</p>}
            {!evaluation ? (
              <button className="primary-button quest-submit" disabled={!answer.trim() || busy} onClick={() => void submitAnswer()}>
                <Send size={17} /> {busy ? 'AI 正在阅卷...' : '提交本关答案'}
              </button>
            ) : (
              <button
                className="primary-button quest-submit"
                disabled={busy}
                onClick={() => isLast ? void finishChallenge() : nextQuestion()}
              >
                {isLast ? <Trophy size={17} /> : <ChevronRight size={17} />}
                {busy ? '正在结算...' : isLast ? '完成闯关并自动结算' : '进入下一关'}
              </button>
            )}
          </article>
          <aside className="coach-panel">
            {!evaluation ? (
              <div className="coach-waiting">
                <span><Bot /></span>
                <h3>AI 面试官在等你</h3>
                <p>提交后会从准确性、结构和工程深度三个角度即时反馈。</p>
                <div className="coach-rule"><Check size={14} /> 不会因为写得长就虚高评分</div>
                <div className="coach-rule"><Check size={14} /> 自动记录弱点并安排复习</div>
              </div>
            ) : (
              <div className="evaluation-panel">
                <div className="score-seal"><strong>{Math.round(evaluation.score)}</strong><small>本关得分</small></div>
                <h3>{evaluation.verdict}</h3>
                {evaluation.strengths.length > 0 && <div className="feedback-group good"><span>答对了</span>{evaluation.strengths.map((item) => <p key={item}><Check size={13} />{item}</p>)}</div>}
                {evaluation.gaps.length > 0 && <div className="feedback-group gap"><span>还差一点</span>{evaluation.gaps.map((item) => <p key={item}><Target size={13} />{item}</p>)}</div>}
                <details><summary>查看更好的回答</summary><p>{evaluation.betterAnswer}</p></details>
              </div>
            )}
          </aside>
        </section>
      </div>
    )
  }

  return (
    <div className="page">
      <header className="page-heading challenge-heading">
        <div>
          <p className="eyebrow">AI QUEST MODE</p>
          <h1>今天，想攻克什么？</h1>
          <p>输入一个主题，AI 会自动把它拆成由浅入深的闯关题。</p>
        </div>
        <span className={`ai-status-pill ${aiStatus?.configured ? 'online' : ''}`}>
          <Bot size={15} /> {aiStatus?.configured ? `AI 已连接 · ${aiStatus.model}` : '本地模式可直接开始'}
        </span>
      </header>
      <section className="challenge-setup-grid">
        <article className="challenge-builder">
          <div className="builder-number">01</div>
          <h2>写下你的学习目标</h2>
          <p>可以是一个知识点，也可以是一整段你想补齐的能力。</p>
          <label className="goal-input">
            <WandSparkles size={20} />
            <textarea
              autoFocus
              value={goal}
              onChange={(event) => setGoal(event.target.value)}
              placeholder="例如：我想搞懂 RAG 中为什么需要 Reranker，以及工程上如何评估..."
            />
          </label>
          <div className="topic-suggestions">
            <span>从知识地图选择：</span>
            {topics.slice().sort((a, b) => a.mastery - b.mastery).slice(0, 6).map((topic) => (
              <button key={topic.id} onClick={() => selectTopic(topic)}>{topic.name}<small>Lv{topic.mastery}</small></button>
            ))}
          </div>
          <div className="builder-section">
            <div><span className="builder-index">02</span><h3>选择关卡强度</h3></div>
            <div className="difficulty-picker">
              <button className={difficulty === 'beginner' ? 'active' : ''} onClick={() => setDifficulty('beginner')}><BookOpen /><strong>理解入门</strong><small>定义、动机、机制</small></button>
              <button className={difficulty === 'interview' ? 'active' : ''} onClick={() => setDifficulty('interview')}><MessageSquareText /><strong>面试实战</strong><small>表达、场景、权衡</small></button>
              <button className={difficulty === 'deep' ? 'active' : ''} onClick={() => setDifficulty('deep')}><BrainCircuit /><strong>高级深挖</strong><small>故障、规模、选型</small></button>
            </div>
          </div>
          <div className="builder-options">
            <label><span>所属模块</span><input value={module} onChange={(event) => setModule(event.target.value)} /></label>
            <div><span>闯关数量</span><div className="count-picker">{[3, 5, 7].map((count) => <button className={questionCount === count ? 'active' : ''} key={count} onClick={() => setQuestionCount(count)}>{count} 关</button>)}</div></div>
          </div>
          {error && <p className="form-error">{error}</p>}
          <button className="primary-button launch-quest" disabled={!goal.trim()} onClick={() => void startChallenge()}>
            <Swords size={20} /> 生成关卡，开始挑战
          </button>
        </article>
        <aside className="quest-preview">
          <p className="eyebrow">YOUR QUEST</p>
          <div className="preview-emblem"><Swords /></div>
          <h2>{goal.trim() || '等待选择目标'}</h2>
          <p>{goal.trim() ? 'AI 将沿着这条路线验证你的真实掌握度。' : '写下目标后，这里会生成你的专属挑战路线。'}</p>
          <div className="preview-route">
            {['概念入口', '机制迷宫', '工程关卡', '权衡试炼', '终极追问'].slice(0, questionCount === 3 ? 3 : 5).map((item, index) => (
              <div key={item}><span>{index + 1}</span><strong>{item}</strong><i /></div>
            ))}
          </div>
          <button className="config-link" onClick={() => setShowConfig((current) => !current)}><Settings2 size={15} /> {aiStatus?.configured ? '更换 AI 模型' : '连接 AI，开启个性化出题'}</button>
        </aside>
      </section>
      {showConfig && (
        <section className="ai-config-card">
          <div><span><Bot /></span><div><h2>连接 OpenAI 兼容接口</h2><p>密钥只保存在 E 盘，并仅用于请求你填写的 AI 接口，不会进入 GitHub。</p></div></div>
          <div className="config-fields">
            <label><span>接口地址</span><input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} /></label>
            <label><span>模型名称</span><input value={model} onChange={(event) => setModel(event.target.value)} /></label>
            <label><span>API Key</span><input type="password" value={apiKey} onChange={(event) => setApiKey(event.target.value)} placeholder={aiStatus?.configured ? '输入新 Key 以替换当前配置' : 'sk-...'} /></label>
            <button className="primary-button" disabled={!baseUrl || !model || !apiKey || busy} onClick={() => void saveConfig()}>{busy ? '保存中...' : '保存并启用 AI'}</button>
          </div>
        </section>
      )}
    </div>
  )
}

function LogsPage({
  sessions,
  onDelete,
}: {
  sessions: Session[]
  onDelete: (session: Session) => Promise<void>
}) {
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
                    <button
                      className="session-delete"
                      onClick={() => void onDelete(session)}
                      aria-label={`删除 ${session.topicName} 学习记录`}
                      title="删除这条记录"
                    >
                      <Trash2 size={15} />
                      <span>删除</span>
                    </button>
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
  onImport,
}: {
  health: Health | null
  refresh: () => Promise<void>
  setToast: (message: string) => void
  onImport: () => void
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
          <button className="ghost-button" onClick={onImport}><Upload size={17} /> 导入 Skill 结算</button>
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
