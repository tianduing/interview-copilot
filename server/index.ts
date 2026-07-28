import { existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import express from 'express'
import { z } from 'zod'
import {
  AIChallengeService,
  challengeRequestSchema,
  evaluationRequestSchema,
} from './ai.js'
import { LearningDatabase } from './db.js'

const moduleDir = path.dirname(fileURLToPath(import.meta.url))
const rootDir = existsSync(path.join(process.cwd(), 'package.json'))
  ? process.cwd()
  : path.resolve(moduleDir, '..', '..')
const preferredStorageRoot =
  process.platform === 'win32' && existsSync('E:\\')
    ? 'E:\\InterviewCopilotData'
    : rootDir
const storageRoot = path.resolve(
  process.env.INTERVIEW_COPILOT_STORAGE_ROOT ?? preferredStorageRoot,
)
const dataDir = path.resolve(
  process.env.INTERVIEW_COPILOT_DATA_DIR ?? path.join(storageRoot, 'data'),
)
const backupDir = path.resolve(
  process.env.INTERVIEW_COPILOT_BACKUP_DIR ?? path.join(storageRoot, 'backups'),
)
const port = Number(process.env.PORT ?? 8787)
const db = new LearningDatabase(dataDir, backupDir)
const ai = new AIChallengeService(storageRoot)
const app = express()

app.disable('x-powered-by')
app.use(express.json({ limit: '10mb' }))

app.get('/api/health', (_request, response) => {
  response.json(db.health())
})

app.get('/api/dashboard', (_request, response) => {
  response.json(db.dashboard())
})

app.get('/api/topics', (_request, response) => {
  response.json(db.topics())
})

app.get('/api/sessions', (request, response) => {
  const limit = Math.min(Math.max(Number(request.query.limit ?? 50), 1), 500)
  response.json(db.sessions(limit))
})

app.post('/api/topics', (request, response) => {
  const input = z
    .object({
      name: z.string().min(1).max(100),
      module: z.string().min(1).max(100),
      importance: z.number().int().min(1).max(5).optional(),
      mastery: z.number().int().min(0).max(5).optional(),
    })
    .parse(request.body)
  response.status(201).json({ id: db.createTopic(input) })
})

app.patch('/api/topics/:id', (request, response) => {
  const input = z
    .object({
      mastery: z.number().int().min(0).max(5).optional(),
      importance: z.number().int().min(1).max(5).optional(),
      nextReviewAt: z.string().optional(),
    })
    .parse(request.body)
  const updated = db.updateTopic(request.params.id, input)
  response.status(updated ? 200 : 404).json({ updated })
})

app.delete('/api/topics/:id', (request, response) => {
  const deleted = db.deleteTopic(request.params.id)
  response.status(deleted ? 200 : 404).json({ deleted })
})

app.delete('/api/sessions/:id', (request, response) => {
  const deleted = db.deleteSession(request.params.id)
  response.status(deleted ? 200 : 404).json({ deleted })
})

app.post('/api/skill-records', (request, response) => {
  const result = db.importSkillRecord(request.body)
  response.status(201).json(result)
})

app.get('/api/ai/status', (_request, response) => {
  response.json(ai.status())
})

app.put('/api/ai/config', (request, response) => {
  response.json(ai.saveConfig(request.body))
})

app.post('/api/ai/challenges', async (request, response) => {
  const input = challengeRequestSchema.parse(request.body)
  response.status(201).json(await ai.generateChallenge(input))
})

app.post('/api/ai/evaluate', async (request, response) => {
  const input = evaluationRequestSchema.parse(request.body)
  response.json(await ai.evaluate(input))
})

app.get('/api/export', (_request, response) => {
  response
    .attachment(`interview-copilot-${new Date().toISOString().slice(0, 10)}.json`)
    .json(db.exportSnapshot())
})

app.post('/api/import', (request, response) => {
  response.json(db.restoreSnapshot(request.body))
})

app.post('/api/backups', (_request, response) => {
  response.status(201).json(db.createBackup())
})

app.use((error: unknown, _request: express.Request, response: express.Response, _next: express.NextFunction) => {
  if (error instanceof z.ZodError) {
    response.status(400).json({
      error: '提交的数据格式不正确',
      issues: error.issues,
    })
    return
  }
  console.error(error)
  response.status(500).json({ error: '服务器暂时无法完成这个操作' })
})

const webDir = path.join(rootDir, 'dist')
app.use(express.static(webDir, { index: false }))
app.get('*splat', (_request, response) => {
  response.sendFile(path.join(webDir, 'index.html'))
})

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Interview Copilot is ready at http://127.0.0.1:${port}`)
})

function shutdown() {
  server.close(() => {
    db.close()
    process.exit(0)
  })
}

process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
