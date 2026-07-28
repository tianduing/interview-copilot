import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { LearningDatabase } from './db.js'

test('imports a skill record, updates mastery, and creates a recoverable snapshot', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'interview-copilot-'))
  const dataDir = path.join(root, 'data')
  const backupDir = path.join(root, 'backups')
  const db = new LearningDatabase(dataDir, backupDir)

  const result = db.importSkillRecord({
    version: '1.0',
    date: '2026-07-28',
    mode: 'interview',
    topic: {
      name: 'Reranker',
      module: 'RAG',
      importance: 5,
      masteryBefore: 1,
      masteryAfter: 3,
    },
    session: {
      durationMinutes: 25,
      summary: '能够解释两阶段检索与重排。',
      mastered: ['Reranker 的作用'],
      weakPoints: ['线上延迟'],
      nextTopic: 'Cross-Encoder 优化',
    },
    attempt: {
      question: '为什么需要 Reranker？',
      answer: '提高候选结果的相关性。',
      feedback: '补充成本权衡。',
      scores: {
        accuracy: 80,
        structure: 75,
        engineering: 65,
        tradeoff: 60,
        credibility: 70,
        clarity: 82,
      },
    },
  })

  assert.ok(result.sessionId)
  const topic = db.topics().find((item) => item.name === 'Reranker')
  assert.equal(topic?.mastery, 3)
  assert.equal(db.sessions()[0]?.xp, 60)
  assert.equal(db.health().ok, true)
  const snapshot = db.exportSnapshot()
  assert.equal(snapshot.sessions.length, 1)

  db.close()
  rmSync(root, { recursive: true, force: true })
})

test('round-trips a full export without losing records', () => {
  const firstRoot = mkdtempSync(path.join(tmpdir(), 'interview-copilot-a-'))
  const secondRoot = mkdtempSync(path.join(tmpdir(), 'interview-copilot-b-'))
  const first = new LearningDatabase(path.join(firstRoot, 'data'), path.join(firstRoot, 'backups'))
  const snapshot = first.exportSnapshot()
  const second = new LearningDatabase(
    path.join(secondRoot, 'data'),
    path.join(secondRoot, 'backups'),
  )

  const restored = second.restoreSnapshot(snapshot)
  assert.equal(restored.topics, snapshot.topics.length)
  assert.equal(second.topics().length, first.topics().length)

  first.close()
  second.close()
  rmSync(firstRoot, { recursive: true, force: true })
  rmSync(secondRoot, { recursive: true, force: true })
})

test('deletes sessions and topics while preserving database integrity', () => {
  const root = mkdtempSync(path.join(tmpdir(), 'interview-copilot-delete-'))
  const db = new LearningDatabase(path.join(root, 'data'), path.join(root, 'backups'))
  const created = db.importSkillRecord({
    version: '1.0',
    mode: 'learn',
    topic: {
      name: '临时测试主题',
      module: '测试',
      importance: 3,
      masteryBefore: 0,
      masteryAfter: 1,
    },
    session: {
      durationMinutes: 10,
      summary: '用于删除测试。',
      mastered: [],
      weakPoints: [],
      nextTopic: '',
    },
  })

  assert.equal(db.deleteSession(created.sessionId), true)
  assert.equal(db.sessions().length, 0)
  assert.equal(db.deleteTopic(created.topicId), true)
  assert.equal(
    db.topics().some((topic) => topic.id === created.topicId),
    false,
  )
  assert.equal(db.health().ok, true)
  db.close()
  rmSync(root, { recursive: true, force: true })
})
