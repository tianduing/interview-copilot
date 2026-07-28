import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'

const configSchema = z.object({
  baseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
})

export const challengeRequestSchema = z.object({
  topic: z.string().min(1).max(160),
  module: z.string().min(1).max(100).default('自定义主题'),
  difficulty: z.enum(['beginner', 'interview', 'deep']).default('interview'),
  questionCount: z.number().int().min(3).max(8).default(5),
})

export const evaluationRequestSchema = z.object({
  topic: z.string().min(1),
  module: z.string().min(1),
  difficulty: z.enum(['beginner', 'interview', 'deep']),
  question: z.string().min(1),
  goal: z.string().min(1),
  expectedPoints: z.array(z.string()).default([]),
  answer: z.string().min(1).max(10000),
})

const challengeSchema = z.object({
  title: z.string().min(1),
  topic: z.string().min(1),
  module: z.string().min(1),
  briefing: z.string().min(1),
  questions: z.array(
    z.object({
      id: z.string().min(1),
      question: z.string().min(1),
      goal: z.string().min(1),
      hint: z.string().min(1),
      expectedPoints: z.array(z.string()).min(1),
    }),
  ),
})

const evaluationSchema = z.object({
  score: z.number().min(0).max(100),
  verdict: z.string().min(1),
  strengths: z.array(z.string()),
  gaps: z.array(z.string()),
  betterAnswer: z.string().min(1),
  followUp: z.string().default(''),
})

export type Challenge = z.infer<typeof challengeSchema> & { source: 'ai' | 'offline' }
export type Evaluation = z.infer<typeof evaluationSchema> & { source: 'ai' | 'offline' }

function stripJsonFence(value: string) {
  return value
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

export class AIChallengeService {
  private readonly configPath: string

  constructor(storageRoot: string) {
    mkdirSync(storageRoot, { recursive: true })
    this.configPath = path.join(storageRoot, 'ai-config.json')
  }

  status() {
    const config = this.loadConfig()
    return {
      configured: Boolean(config),
      baseUrl: config?.baseUrl ?? 'https://api.openai.com/v1',
      model: config?.model ?? 'gpt-5-mini',
      configPath: this.configPath,
    }
  }

  saveConfig(raw: unknown) {
    const config = configSchema.parse(raw)
    const temporary = `${this.configPath}.tmp`
    writeFileSync(temporary, JSON.stringify(config, null, 2), 'utf8')
    renameSync(temporary, this.configPath)
    return this.status()
  }

  private loadConfig() {
    const fromEnvironment = {
      baseUrl: process.env.OPENAI_BASE_URL,
      apiKey: process.env.OPENAI_API_KEY,
      model: process.env.OPENAI_MODEL,
    }
    if (fromEnvironment.baseUrl && fromEnvironment.apiKey && fromEnvironment.model) {
      return configSchema.parse(fromEnvironment)
    }
    if (!existsSync(this.configPath)) return null
    try {
      return configSchema.parse(JSON.parse(readFileSync(this.configPath, 'utf8')))
    } catch {
      return null
    }
  }

  async generateChallenge(raw: unknown): Promise<Challenge> {
    const input = challengeRequestSchema.parse(raw)
    const config = this.loadConfig()
    if (!config) return this.offlineChallenge(input)

    const difficultyLabel = {
      beginner: '入门理解',
      interview: '技术面试',
      deep: '高级工程追问',
    }[input.difficulty]
    const prompt = `为学习者生成一套逐级技术闯关题。
主题：${input.topic}
模块：${input.module}
难度：${difficultyLabel}
题数：${input.questionCount}

要求：
1. 从定义和动机开始，逐步进入机制、场景、权衡与故障排查。
2. 每题只考一个清晰能力点，适合用户用 1-3 分钟文字回答。
3. 不要直接泄露答案；hint 只能给思考方向。
4. expectedPoints 给出 2-5 个评分要点。
5. 严格返回 JSON，不要 Markdown。

JSON 结构：
{"title":"闯关标题","topic":"稳定主题名","module":"所属模块","briefing":"一句话任务说明","questions":[{"id":"q1","question":"问题","goal":"本关考察能力","hint":"提示","expectedPoints":["要点1","要点2"]}]}`

    const result = await this.callAI(config, '你是严格而鼓励人的高级技术面试官。', prompt)
    const parsed = challengeSchema.parse(result)
    return { ...parsed, questions: parsed.questions.slice(0, input.questionCount), source: 'ai' }
  }

  async evaluate(raw: unknown): Promise<Evaluation> {
    const input = evaluationRequestSchema.parse(raw)
    const config = this.loadConfig()
    if (!config) return this.offlineEvaluation(input)

    const prompt = `请评价学习者的技术面试回答。
主题：${input.module} / ${input.topic}
题目：${input.question}
考察目标：${input.goal}
参考评分点：${input.expectedPoints.join('；')}
学习者回答：${input.answer}

要求：
1. 评分 0-100，严格但鼓励，不因回答长而虚高。
2. strengths 只写确实答对的点。
3. gaps 写最重要的 1-3 个缺口。
4. betterAnswer 给出可直接学习的精炼示范回答。
5. followUp 给一道自然追问；若当前回答低于 50 分，追问应先补基础。
6. 严格返回 JSON，不要 Markdown。

JSON 结构：
{"score":78,"verdict":"一句话评价","strengths":["优点"],"gaps":["缺口"],"betterAnswer":"示范回答","followUp":"追问"}`
    const result = await this.callAI(config, '你是技术准确、反馈具体的高级面试官。', prompt)
    return { ...evaluationSchema.parse(result), source: 'ai' }
  }

  private async callAI(
    config: z.infer<typeof configSchema>,
    system: string,
    user: string,
  ): Promise<unknown> {
    const endpoint = `${config.baseUrl.replace(/\/+$/, '')}/chat/completions`
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: config.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
      signal: AbortSignal.timeout(90_000),
    })
    if (!response.ok) {
      const detail = await response.text()
      throw new Error(`AI 服务返回 ${response.status}：${detail.slice(0, 240)}`)
    }
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string | Array<{ text?: string }> } }>
    }
    const content = payload.choices?.[0]?.message?.content
    const text = Array.isArray(content)
      ? content.map((item) => item.text ?? '').join('')
      : content
    if (!text) throw new Error('AI 没有返回可解析的内容')
    return JSON.parse(stripJsonFence(text))
  }

  private offlineChallenge(input: z.infer<typeof challengeRequestSchema>): Challenge {
    const templates = [
      {
        question: `请用一句话定义「${input.topic}」，再说清它主要解决什么问题。`,
        goal: '建立清晰定义与问题意识',
        hint: '先说“它是什么”，再说“没有它会怎样”。',
        expectedPoints: ['准确的概念边界', '解决的核心问题'],
      },
      {
        question: `「${input.topic}」的核心工作流程是什么？请按输入、处理、输出说明。`,
        goal: '解释核心机制',
        hint: '把它画成一条三到五步的数据流。',
        expectedPoints: ['关键步骤', '输入输出关系', '核心机制'],
      },
      {
        question: `如果要在真实项目中落地「${input.topic}」，你会先做哪三个工程决策？`,
        goal: '从知识走向工程落地',
        hint: '考虑数据、组件选型、指标和上线方式。',
        expectedPoints: ['工程决策', '评估指标', '实施顺序'],
      },
      {
        question: `「${input.topic}」最重要的收益、代价和不适用场景分别是什么？`,
        goal: '展示权衡意识',
        hint: '不要只讲优点，说明何时不该用。',
        expectedPoints: ['核心收益', '成本代价', '不适用场景'],
      },
      {
        question: `假设「${input.topic}」上线后效果突然变差，你会如何定位问题？`,
        goal: '考察故障排查与高级追问能力',
        hint: '从现象、指标、链路分层和实验验证入手。',
        expectedPoints: ['定位顺序', '关键指标', '验证方法', '修复策略'],
      },
      {
        question: `请把「${input.topic}」与一个相邻技术比较，并说明你的选择依据。`,
        goal: '考察技术选型能力',
        hint: '用场景、效果、成本三个维度比较。',
        expectedPoints: ['替代方案', '比较维度', '选择依据'],
      },
      {
        question: `如果规模扩大十倍，「${input.topic}」最先出现的瓶颈可能是什么？`,
        goal: '考察规模化思维',
        hint: '考虑延迟、吞吐、成本、数据一致性。',
        expectedPoints: ['规模瓶颈', '可观测指标', '优化路径'],
      },
      {
        question: `请给出一段 30 秒的「${input.topic}」面试回答。`,
        goal: '压缩并结构化表达',
        hint: '结论先行：定义 → 价值 → 机制 → 权衡。',
        expectedPoints: ['结论先行', '结构完整', '表达简洁'],
      },
    ]
    return {
      title: `${input.topic} · ${input.questionCount} 关挑战`,
      topic: input.topic,
      module: input.module,
      briefing: '从概念到工程权衡，逐关证明你真的掌握了它。',
      questions: templates.slice(0, input.questionCount).map((item, index) => ({
        id: `q${index + 1}`,
        ...item,
      })),
      source: 'offline',
    }
  }

  private offlineEvaluation(
    input: z.infer<typeof evaluationRequestSchema>,
  ): Evaluation {
    const length = input.answer.trim().length
    const structureBonus = /首先|其次|最后|第一|第二|一是|二是|总的来说/.test(input.answer)
      ? 8
      : 0
    const engineeringBonus = /指标|延迟|吞吐|成本|上线|监控|数据|故障|项目/.test(
      input.answer,
    )
      ? 8
      : 0
    const base = length < 20 ? 30 : length < 80 ? 52 : length < 180 ? 66 : 73
    const score = Math.min(82, base + structureBonus + engineeringBonus)
    const gaps = [
      ...(length < 80 ? ['回答过短，核心因果链还不完整'] : []),
      ...(!structureBonus ? ['缺少结论先行的结构'] : []),
      ...(!engineeringBonus ? ['缺少工程指标、场景或故障处理证据'] : []),
    ]
    return {
      score,
      verdict:
        score >= 75
          ? '基础表达已经成立，下一步要增加更具体的工程证据。'
          : '抓到了一部分重点，但还需要补齐机制和工程落地。',
      strengths: length >= 80 ? ['完成了较完整的独立作答'] : ['愿意先独立作答'],
      gaps: gaps.length ? gaps.slice(0, 3) : ['可以进一步补充取舍依据'],
      betterAnswer: `建议按“${input.topic}是什么 → 为什么需要 → 核心流程 → 项目指标 → 主要权衡”的顺序重新组织，并覆盖：${input.expectedPoints.join('、')}。`,
      followUp: `如果把「${input.topic}」放进真实项目，你会用什么指标证明它有效？`,
      source: 'offline',
    }
  }
}

