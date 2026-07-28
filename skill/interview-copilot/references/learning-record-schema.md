# Learning record schema

Output exactly one record after a completed learning loop. Use valid JSON inside `<learning_record>` tags.

```json
{
  "version": "1.0",
  "date": "2026-07-28",
  "mode": "interview",
  "topic": {
    "name": "Reranker",
    "module": "RAG",
    "importance": 5,
    "masteryBefore": 1,
    "masteryAfter": 2
  },
  "session": {
    "durationMinutes": 25,
    "summary": "能够说明两阶段检索中重排的作用。",
    "mastered": [
      "向量召回与精排的职责边界"
    ],
    "weakPoints": [
      "Cross-Encoder 的线上延迟优化"
    ],
    "nextTopic": "Reranker 的离线与线上评估",
    "xp": 40
  },
  "attempt": {
    "question": "为什么 RAG 需要 Reranker？",
    "answer": "The user's answer, summarized faithfully when long.",
    "feedback": "The most important actionable feedback.",
    "scores": {
      "accuracy": 78,
      "structure": 75,
      "engineering": 63,
      "tradeoff": 58,
      "credibility": 70,
      "clarity": 82
    }
  },
  "review": {
    "nextReviewAt": "2026-07-31"
  }
}
```

## Field rules

- `mode` must be `learn`, `recall`, `interview`, or `review`.
- Use the user's local calendar date.
- Use a stable, concise topic name and module name so repeated sessions merge into the same knowledge node.
- Keep `importance`, `masteryBefore`, and `masteryAfter` as integers within their defined 1–5 or 0–5 ranges.
- Estimate `durationMinutes` conservatively from the interaction; ask when timing matters and cannot be inferred.
- Keep `mastered` and `weakPoints` evidence-based and specific.
- Omit `attempt` only when the user gave no answer that could be evaluated.
- Set `nextReviewAt` using the mastery rubric unless the user specifies a schedule.
- Suggested XP: 20 for completing a loop, +15 per validated mastery level gained, +10 for a no-hint transfer answer. Do not reward passive reading with mastery XP.

