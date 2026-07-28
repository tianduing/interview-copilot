import { randomUUID } from 'node:crypto'
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'

const DEFAULT_MODULES = [
  {
    module: 'RAG',
    topics: [
      ['Chunking 策略', 3, 4],
      ['Embedding 选型', 2, 4],
      ['Hybrid Search', 2, 4],
      ['Reranker', 1, 5],
    ],
  },
  {
    module: 'LLM 基础',
    topics: [
      ['Transformer', 3, 5],
      ['Prompt Engineering', 3, 3],
      ['模型评估', 1, 4],
    ],
  },
  {
    module: 'Agent',
    topics: [
      ['Tool Calling', 2, 4],
      ['Memory', 1, 4],
      ['Planning', 1, 4],
    ],
  },
  {
    module: 'Backend',
    topics: [
      ['并发与异步', 3, 5],
      ['缓存设计', 2, 5],
      ['数据库索引', 3, 5],
    ],
  },
  {
    module: '系统设计',
    topics: [
      ['高可用设计', 1, 5],
      ['消息队列', 2, 5],
      ['可观测性', 1, 4],
    ],
  },
] as const

export const skillRecordSchema = z.object({
  version: z.string().default('1.0'),
  date: z.string().optional(),
  mode: z.enum(['learn', 'recall', 'interview', 'review']),
  topic: z.object({
    name: z.string().min(1),
    module: z.string().min(1),
    importance: z.number().int().min(1).max(5),
    masteryBefore: z.number().int().min(0).max(5),
    masteryAfter: z.number().int().min(0).max(5),
  }),
  session: z.object({
    durationMinutes: z.number().int().min(1).max(600),
    summary: z.string().min(1),
    mastered: z.array(z.string()).default([]),
    weakPoints: z.array(z.string()).default([]),
    nextTopic: z.string().default(''),
    xp: z.number().int().min(0).max(1000).optional(),
  }),
  attempt: z
    .object({
      question: z.string().min(1),
      answer: z.string().default(''),
      feedback: z.string().default(''),
      scores: z.object({
        accuracy: z.number().min(0).max(100),
        structure: z.number().min(0).max(100),
        engineering: z.number().min(0).max(100),
        tradeoff: z.number().min(0).max(100),
        credibility: z.number().min(0).max(100),
        clarity: z.number().min(0).max(100),
      }),
    })
    .optional(),
  review: z.object({ nextReviewAt: z.string().optional() }).optional(),
})

export type SkillRecord = z.infer<typeof skillRecordSchema>

const snapshotSchema = z.object({
  version: z.literal(1),
  exportedAt: z.string(),
  topics: z.array(z.record(z.string(), z.unknown())),
  sessions: z.array(z.record(z.string(), z.unknown())),
  attempts: z.array(z.record(z.string(), z.unknown())),
})

type Snapshot = z.infer<typeof snapshotSchema>

function localDate(date = new Date()) {
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, '0')
  const day = `${date.getDate()}`.padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(days: number) {
  const date = new Date()
  date.setHours(12, 0, 0, 0)
  date.setDate(date.getDate() + days)
  return localDate(date)
}

function nextReviewFor(mastery: number) {
  return addDays([1, 1, 3, 7, 14, 30][mastery] ?? 1)
}

function values<T extends Record<string, unknown>>(rows: T[]) {
  return rows.map((row) => ({ ...row }))
}

export class LearningDatabase {
  private db: DatabaseSync
  private readonly dbPath: string
  private readonly backupDir: string

  constructor(dataDir: string, backupDir: string) {
    mkdirSync(dataDir, { recursive: true })
    mkdirSync(backupDir, { recursive: true })
    this.dbPath = path.join(dataDir, 'interview-copilot.sqlite')
    this.backupDir = backupDir
    this.db = this.openRecoverably()
    this.configure()
    this.migrate()
    this.seed()
  }

  private openRecoverably() {
    try {
      const db = new DatabaseSync(this.dbPath)
      const result = db.prepare('PRAGMA quick_check').get() as Record<string, string>
      if (!Object.values(result).includes('ok')) {
        db.close()
        throw new Error('SQLite integrity check failed')
      }
      return db
    } catch (error) {
      if (existsSync(this.dbPath)) {
        renameSync(
          this.dbPath,
          `${this.dbPath}.corrupt-${new Date().toISOString().replaceAll(':', '-')}`,
        )
      }
      const db = new DatabaseSync(this.dbPath)
      console.warn('Created a fresh database after recovery:', error)
      return db
    }
  }

  private configure() {
    this.db.exec(`
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = FULL;
      PRAGMA foreign_keys = ON;
      PRAGMA busy_timeout = 5000;
    `)
  }

  private migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS topics (
        id TEXT PRIMARY KEY,
        module TEXT NOT NULL,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        mastery INTEGER NOT NULL DEFAULT 0 CHECK (mastery BETWEEN 0 AND 5),
        importance INTEGER NOT NULL DEFAULT 3 CHECK (importance BETWEEN 1 AND 5),
        total_minutes INTEGER NOT NULL DEFAULT 0,
        question_count INTEGER NOT NULL DEFAULT 0,
        last_studied_at TEXT,
        next_review_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        UNIQUE(module, name)
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        session_date TEXT NOT NULL,
        mode TEXT NOT NULL CHECK (mode IN ('learn', 'recall', 'interview', 'review')),
        duration_minutes INTEGER NOT NULL,
        summary TEXT NOT NULL,
        mastered_json TEXT NOT NULL DEFAULT '[]',
        weak_points_json TEXT NOT NULL DEFAULT '[]',
        next_topic TEXT NOT NULL DEFAULT '',
        xp INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS attempts (
        id TEXT PRIMARY KEY,
        topic_id TEXT NOT NULL REFERENCES topics(id) ON DELETE CASCADE,
        session_id TEXT REFERENCES sessions(id) ON DELETE SET NULL,
        question TEXT NOT NULL,
        answer TEXT NOT NULL DEFAULT '',
        feedback TEXT NOT NULL DEFAULT '',
        accuracy INTEGER NOT NULL DEFAULT 0,
        structure INTEGER NOT NULL DEFAULT 0,
        engineering INTEGER NOT NULL DEFAULT 0,
        tradeoff INTEGER NOT NULL DEFAULT 0,
        credibility INTEGER NOT NULL DEFAULT 0,
        clarity INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_topics_review ON topics(next_review_at);
      CREATE INDEX IF NOT EXISTS idx_sessions_date ON sessions(session_date);
      CREATE INDEX IF NOT EXISTS idx_attempts_topic ON attempts(topic_id);
    `)
  }

  private seed() {
    const count = this.db.prepare('SELECT COUNT(*) AS count FROM topics').get() as {
      count: number
    }
    if (count.count > 0) return

    const now = new Date().toISOString()
    const insert = this.db.prepare(`
      INSERT INTO topics (
        id, module, name, mastery, importance, next_review_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      for (const group of DEFAULT_MODULES) {
        for (const [name, mastery, importance] of group.topics) {
          insert.run(
            randomUUID(),
            group.module,
            name,
            mastery,
            importance,
            mastery > 0 ? addDays(mastery) : localDate(),
            now,
            now,
          )
        }
      }
      this.db.exec('COMMIT')
      this.createBackup()
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  health() {
    const integrity = this.db.prepare('PRAGMA integrity_check').get()
    return {
      ok: Object.values(integrity as Record<string, string>).includes('ok'),
      database: this.dbPath,
      latestBackup: path.join(this.backupDir, 'latest.json'),
    }
  }

  topics() {
    return values(
      this.db
        .prepare(
          `SELECT
            id, module, name, description, mastery, importance,
            total_minutes AS totalMinutes,
            question_count AS questionCount,
            last_studied_at AS lastStudiedAt,
            next_review_at AS nextReviewAt,
            created_at AS createdAt,
            updated_at AS updatedAt
          FROM topics
          ORDER BY module, importance DESC, name`,
        )
        .all() as Record<string, unknown>[],
    )
  }

  sessions(limit = 50): Array<Record<string, unknown>> {
    const rows = values(
      this.db
        .prepare(
          `SELECT
            s.id, s.session_date AS sessionDate, s.mode,
            s.duration_minutes AS durationMinutes, s.summary,
            s.mastered_json AS masteredJson,
            s.weak_points_json AS weakPointsJson,
            s.next_topic AS nextTopic, s.xp, s.created_at AS createdAt,
            t.name AS topicName, t.module
          FROM sessions s
          JOIN topics t ON t.id = s.topic_id
          ORDER BY s.created_at DESC
          LIMIT ?`,
        )
        .all(limit) as Record<string, unknown>[],
    )
    return rows.map((session): Record<string, unknown> => ({
      ...session,
      mastered: JSON.parse(String(session.masteredJson)),
      weakPoints: JSON.parse(String(session.weakPointsJson)),
      masteredJson: undefined,
      weakPointsJson: undefined,
    }))
  }

  dashboard() {
    const topics = this.topics()
    const sessions = this.sessions(200)
    const today = localDate()
    const weekStart = new Date()
    weekStart.setHours(0, 0, 0, 0)
    weekStart.setDate(weekStart.getDate() - 6)
    const weekStartString = localDate(weekStart)

    const studiedDates = new Set(sessions.map((session) => String(session.sessionDate)))
    let streak = 0
    const cursor = new Date()
    cursor.setHours(12, 0, 0, 0)
    if (!studiedDates.has(localDate(cursor))) cursor.setDate(cursor.getDate() - 1)
    while (studiedDates.has(localDate(cursor))) {
      streak += 1
      cursor.setDate(cursor.getDate() - 1)
    }

    const weekSessions = sessions.filter(
      (session) => String(session.sessionDate) >= weekStartString,
    )
    const totalXp = sessions.reduce((sum, session) => sum + Number(session.xp), 0)
    const averageMastery =
      topics.reduce((sum, topic) => sum + Number(topic.mastery), 0) /
      Math.max(topics.length * 5, 1)
    const dueTopics = topics
      .filter(
        (topic) =>
          topic.nextReviewAt && String(topic.nextReviewAt).slice(0, 10) <= today,
      )
      .sort(
        (a, b) =>
          Number(b.importance) - Number(a.importance) ||
          Number(a.mastery) - Number(b.mastery),
      )
    const growthCandidates = [...topics].sort(
      (a, b) =>
        Number(b.importance) - Number(a.importance) ||
        Number(a.mastery) - Number(b.mastery),
    )
    const todayTasks: Array<Record<string, unknown>> = dueTopics
      .slice(0, 2)
      .map((topic, index) => ({
        id: `review-${topic.id}`,
        type: 'review',
        eyebrow: index === 0 ? '优先复习' : '记忆加固',
        title: topic.name,
        module: topic.module,
        minutes: 10,
        mastery: topic.mastery,
      }))
    const usedTopicNames = new Set(todayTasks.map((task) => String(task.title)))
    for (const topic of growthCandidates) {
      if (todayTasks.length >= 3) break
      if (usedTopicNames.has(String(topic.name))) continue
      todayTasks.push({
        id: `growth-${topic.id}`,
        type: Number(topic.mastery) > 0 ? 'review' : 'learn',
        eyebrow: Number(topic.mastery) > 0 ? '能力加固' : '能力突破',
        title: topic.name,
        module: topic.module,
        minutes: Number(topic.mastery) > 0 ? 15 : 20,
        mastery: topic.mastery,
      })
      usedTopicNames.add(String(topic.name))
    }

    return {
      metrics: {
        streak,
        weeklyMinutes: weekSessions.reduce(
          (sum, session) => sum + Number(session.durationMinutes),
          0,
        ),
        weeklySessions: weekSessions.length,
        totalXp,
        readiness: Math.round(averageMastery * 100),
        masteredTopics: topics.filter((topic) => Number(topic.mastery) >= 4).length,
        dueReviews: dueTopics.length,
      },
      todayTasks,
      recentSessions: sessions.slice(0, 4),
      topics,
    }
  }

  createTopic(input: {
    name: string
    module: string
    importance?: number
    mastery?: number
  }) {
    const existing = this.db
      .prepare('SELECT id FROM topics WHERE module = ? AND name = ?')
      .get(input.module, input.name) as { id: string } | undefined
    if (existing) return existing.id

    const id = randomUUID()
    const now = new Date().toISOString()
    this.db
      .prepare(
        `INSERT INTO topics (
          id, module, name, mastery, importance, next_review_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        id,
        input.module,
        input.name,
        input.mastery ?? 0,
        input.importance ?? 3,
        localDate(),
        now,
        now,
      )
    this.createBackup()
    return id
  }

  updateTopic(
    id: string,
    input: { mastery?: number; importance?: number; nextReviewAt?: string },
  ) {
    const current = this.db
      .prepare('SELECT * FROM topics WHERE id = ?')
      .get(id) as Record<string, unknown> | undefined
    if (!current) return false

    const mastery = input.mastery ?? Number(current.mastery)
    this.db
      .prepare(
        `UPDATE topics SET
          mastery = ?,
          importance = ?,
          next_review_at = ?,
          updated_at = ?
        WHERE id = ?`,
      )
      .run(
        mastery,
        input.importance ?? Number(current.importance),
        input.nextReviewAt ?? nextReviewFor(mastery),
        new Date().toISOString(),
        id,
      )
    this.createBackup()
    return true
  }

  deleteTopic(id: string) {
    const existing = this.db.prepare('SELECT id FROM topics WHERE id = ?').get(id)
    if (!existing) return false
    this.db.prepare('DELETE FROM topics WHERE id = ?').run(id)
    this.createBackup()
    return true
  }

  deleteSession(id: string) {
    const session = this.db
      .prepare(
        `SELECT
          topic_id AS topicId,
          duration_minutes AS durationMinutes
        FROM sessions
        WHERE id = ?`,
      )
      .get(id) as { topicId: string; durationMinutes: number } | undefined
    if (!session) return false

    const attempts = this.db
      .prepare('SELECT COUNT(*) AS count FROM attempts WHERE session_id = ?')
      .get(id) as { count: number }
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.prepare('DELETE FROM sessions WHERE id = ?').run(id)
      this.db
        .prepare(
          `UPDATE topics SET
            total_minutes = MAX(0, total_minutes - ?),
            question_count = MAX(0, question_count - ?),
            updated_at = ?
          WHERE id = ?`,
        )
        .run(
          session.durationMinutes,
          attempts.count,
          new Date().toISOString(),
          session.topicId,
        )
      this.db.exec('COMMIT')
      this.createBackup()
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return true
  }

  importSkillRecord(raw: unknown) {
    const record = skillRecordSchema.parse(raw)
    const existing = this.db
      .prepare('SELECT id FROM topics WHERE module = ? AND name = ?')
      .get(record.topic.module, record.topic.name) as { id: string } | undefined
    const topicId =
      existing?.id ??
      this.createTopic({
        name: record.topic.name,
        module: record.topic.module,
        importance: record.topic.importance,
        mastery: record.topic.masteryBefore,
      })
    const sessionId = randomUUID()
    const now = new Date().toISOString()
    const sessionDate = record.date?.slice(0, 10) || localDate()
    const xp =
      record.session.xp ??
      20 +
        Math.max(0, record.topic.masteryAfter - record.topic.masteryBefore) * 15 +
        Math.floor(record.session.durationMinutes / 5) * 2

    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db
        .prepare(
          `INSERT INTO sessions (
            id, topic_id, session_date, mode, duration_minutes, summary,
            mastered_json, weak_points_json, next_topic, xp, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          sessionId,
          topicId,
          sessionDate,
          record.mode,
          record.session.durationMinutes,
          record.session.summary,
          JSON.stringify(record.session.mastered),
          JSON.stringify(record.session.weakPoints),
          record.session.nextTopic,
          xp,
          now,
        )

      if (record.attempt) {
        this.db
          .prepare(
            `INSERT INTO attempts (
              id, topic_id, session_id, question, answer, feedback,
              accuracy, structure, engineering, tradeoff, credibility, clarity, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            randomUUID(),
            topicId,
            sessionId,
            record.attempt.question,
            record.attempt.answer,
            record.attempt.feedback,
            record.attempt.scores.accuracy,
            record.attempt.scores.structure,
            record.attempt.scores.engineering,
            record.attempt.scores.tradeoff,
            record.attempt.scores.credibility,
            record.attempt.scores.clarity,
            now,
          )
      }

      this.db
        .prepare(
          `UPDATE topics SET
            mastery = ?,
            importance = ?,
            total_minutes = total_minutes + ?,
            question_count = question_count + ?,
            last_studied_at = ?,
            next_review_at = ?,
            updated_at = ?
          WHERE id = ?`,
        )
        .run(
          record.topic.masteryAfter,
          record.topic.importance,
          record.session.durationMinutes,
          record.attempt ? 1 : 0,
          sessionDate,
          record.review?.nextReviewAt ?? nextReviewFor(record.topic.masteryAfter),
          now,
          topicId,
        )
      this.db.exec('COMMIT')
      this.createBackup()
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }

    return { sessionId, topicId, xp }
  }

  exportSnapshot(): Snapshot {
    return {
      version: 1,
      exportedAt: new Date().toISOString(),
      topics: values(this.db.prepare('SELECT * FROM topics').all() as Record<string, unknown>[]),
      sessions: values(
        this.db.prepare('SELECT * FROM sessions').all() as Record<string, unknown>[],
      ),
      attempts: values(
        this.db.prepare('SELECT * FROM attempts').all() as Record<string, unknown>[],
      ),
    }
  }

  restoreSnapshot(raw: unknown) {
    const snapshot = snapshotSchema.parse(raw)
    this.db.exec('BEGIN IMMEDIATE')
    try {
      this.db.exec('DELETE FROM attempts; DELETE FROM sessions; DELETE FROM topics;')
      this.insertRows('topics', snapshot.topics)
      this.insertRows('sessions', snapshot.sessions)
      this.insertRows('attempts', snapshot.attempts)
      this.db.exec('COMMIT')
      this.createBackup()
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
    return {
      topics: snapshot.topics.length,
      sessions: snapshot.sessions.length,
      attempts: snapshot.attempts.length,
    }
  }

  private insertRows(table: 'topics' | 'sessions' | 'attempts', rows: Record<string, unknown>[]) {
    for (const row of rows) {
      const keys = Object.keys(row)
      if (keys.length === 0) continue
      const placeholders = keys.map(() => '?').join(', ')
      this.db
        .prepare(
          `INSERT INTO ${table} (${keys.map((key) => `"${key}"`).join(', ')})
           VALUES (${placeholders})`,
        )
        .run(...keys.map((key) => row[key] as never))
    }
  }

  createBackup() {
    const snapshot = JSON.stringify(this.exportSnapshot(), null, 2)
    const latestPath = path.join(this.backupDir, 'latest.json')
    const latestTemp = `${latestPath}.tmp`
    writeFileSync(latestTemp, snapshot, 'utf8')
    renameSync(latestTemp, latestPath)

    const dailyPath = path.join(this.backupDir, `daily-${localDate()}.json`)
    const dailyTemp = `${dailyPath}.tmp`
    writeFileSync(dailyTemp, snapshot, 'utf8')
    renameSync(dailyTemp, dailyPath)

    const daily = readdirSync(this.backupDir)
      .filter((file) => /^daily-\d{4}-\d{2}-\d{2}\.json$/.test(file))
      .sort()
    for (const stale of daily.slice(0, Math.max(0, daily.length - 30))) {
      unlinkSync(path.join(this.backupDir, stale))
    }
    return { latestPath, dailyPath }
  }

  restoreLatestIfEmpty() {
    const latestPath = path.join(this.backupDir, 'latest.json')
    const count = this.db.prepare('SELECT COUNT(*) AS count FROM sessions').get() as {
      count: number
    }
    if (count.count === 0 && existsSync(latestPath)) {
      return this.restoreSnapshot(JSON.parse(readFileSync(latestPath, 'utf8')))
    }
    return null
  }

  close() {
    this.db.close()
  }
}
