import type {
  AIStatus,
  Challenge,
  DashboardData,
  Evaluation,
  Health,
  Session,
  Topic,
} from './types'

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    headers: options?.body ? { 'Content-Type': 'application/json' } : undefined,
    ...options,
  })
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(body?.error || `请求失败（${response.status}）`)
  }
  return response.json() as Promise<T>
}

export const api = {
  dashboard: () => request<DashboardData>('/api/dashboard'),
  topics: () => request<Topic[]>('/api/topics'),
  sessions: () => request<Session[]>('/api/sessions?limit=200'),
  health: () => request<Health>('/api/health'),
  importSkillRecord: (record: unknown) =>
    request<{ sessionId: string; topicId: string; xp: number }>('/api/skill-records', {
      method: 'POST',
      body: JSON.stringify(record),
    }),
  createTopic: (topic: {
    name: string
    module: string
    mastery: number
    importance: number
  }) =>
    request<{ id: string }>('/api/topics', {
      method: 'POST',
      body: JSON.stringify(topic),
    }),
  updateTopic: (
    id: string,
    update: { mastery?: number; importance?: number; nextReviewAt?: string },
  ) =>
    request<{ updated: boolean }>(`/api/topics/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(update),
    }),
  deleteTopic: (id: string) =>
    request<{ deleted: boolean }>(`/api/topics/${id}`, { method: 'DELETE' }),
  deleteSession: (id: string) =>
    request<{ deleted: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),
  aiStatus: () => request<AIStatus>('/api/ai/status'),
  saveAIConfig: (config: { baseUrl: string; apiKey: string; model: string }) =>
    request<AIStatus>('/api/ai/config', {
      method: 'PUT',
      body: JSON.stringify(config),
    }),
  generateChallenge: (input: {
    topic: string
    module: string
    difficulty: 'beginner' | 'interview' | 'deep'
    questionCount: number
  }) =>
    request<Challenge>('/api/ai/challenges', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  evaluateAnswer: (input: {
    topic: string
    module: string
    difficulty: 'beginner' | 'interview' | 'deep'
    question: string
    goal: string
    expectedPoints: string[]
    answer: string
  }) =>
    request<Evaluation>('/api/ai/evaluate', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  backup: () =>
    request<{ latestPath: string; dailyPath: string }>('/api/backups', {
      method: 'POST',
    }),
  restore: (snapshot: unknown) =>
    request<{ topics: number; sessions: number; attempts: number }>('/api/import', {
      method: 'POST',
      body: JSON.stringify(snapshot),
    }),
}
