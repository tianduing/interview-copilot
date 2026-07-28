export type Mode = 'learn' | 'recall' | 'interview' | 'review'

export interface Topic {
  id: string
  module: string
  name: string
  description: string
  mastery: number
  importance: number
  totalMinutes: number
  questionCount: number
  lastStudiedAt?: string
  nextReviewAt?: string
}

export interface Session {
  id: string
  sessionDate: string
  mode: Mode
  durationMinutes: number
  summary: string
  mastered: string[]
  weakPoints: string[]
  nextTopic: string
  xp: number
  createdAt: string
  topicName: string
  module: string
}

export interface TodayTask {
  id: string
  type: 'review' | 'learn'
  eyebrow: string
  title: string
  module: string
  minutes: number
  mastery: number
}

export interface DashboardData {
  metrics: {
    streak: number
    weeklyMinutes: number
    weeklySessions: number
    totalXp: number
    readiness: number
    masteredTopics: number
    dueReviews: number
  }
  todayTasks: TodayTask[]
  recentSessions: Session[]
  topics: Topic[]
}

export interface Health {
  ok: boolean
  database: string
  latestBackup: string
}

