import path from 'node:path'
import { LearningDatabase } from './db.js'

const root = process.cwd()
const database = new LearningDatabase(
  path.resolve(process.env.INTERVIEW_COPILOT_DATA_DIR ?? path.join(root, 'data')),
  path.resolve(process.env.INTERVIEW_COPILOT_BACKUP_DIR ?? path.join(root, 'backups')),
)
const result = database.createBackup()
database.close()
console.log(`Backup created: ${result.dailyPath}`)

