import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { AIChallengeService } from './ai.js'

test('generates and evaluates an offline challenge without an API key', async () => {
  const root = mkdtempSync(path.join(tmpdir(), 'interview-copilot-ai-'))
  const service = new AIChallengeService(root)
  const challenge = await service.generateChallenge({
    topic: 'Reranker',
    module: 'RAG',
    difficulty: 'interview',
    questionCount: 5,
  })

  assert.equal(challenge.source, 'offline')
  assert.equal(challenge.questions.length, 5)
  assert.match(challenge.questions[0].question, /Reranker/)

  const evaluation = await service.evaluate({
    topic: challenge.topic,
    module: challenge.module,
    difficulty: 'interview',
    question: challenge.questions[0].question,
    goal: challenge.questions[0].goal,
    expectedPoints: challenge.questions[0].expectedPoints,
    answer:
      '首先，Reranker 是对召回候选进行更精细相关性排序的模型。它解决向量召回精度不足的问题，项目里需要监控排序质量、延迟和成本。',
  })

  assert.equal(evaluation.source, 'offline')
  assert.ok(evaluation.score >= 60)
  assert.ok(evaluation.betterAnswer.length > 10)
  rmSync(root, { recursive: true, force: true })
})

