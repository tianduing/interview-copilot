# 砺答 · Interview Copilot

一个本地优先的技术面试学习系统。它把 Interview Copilot Skill 的学习结算单沉淀为知识地图、复习队列和长期学习日志。

## 核心能力

- 今日三项高回报学习任务
- 输入任意学习目标，自动生成 3/5/7 关递进题目
- 逐题作答、即时反馈、自动结算经验和掌握度
- 未配置模型时可使用本地基础关卡，配置 OpenAI 兼容接口后启用 AI 个性化出题
- 0–5 级、基于作答证据的知识地图
- 学习、闭卷、面试、复习四种训练模式
- 可导入 Skill 生成的标准学习结算单
- SQLite 持久化，关闭浏览器后记录仍然存在
- 每次修改自动生成 JSON 快照，并保留最近 30 天每日备份
- 完整数据导出与恢复
- 知识点与单次学习记录均可独立删除
- 不需要云数据库，不需要把个人学习记录提交到 GitHub

## 本机启动

需要 Node.js 22.13 或更高版本。

```bash
npm install
npm run dev
```

开发页面位于 `http://localhost:5173`，本地数据服务位于 `http://127.0.0.1:8787`。

生产模式：

```bash
npm run build
npm start
```

然后访问 `http://127.0.0.1:8787`。

### Windows 开机自动运行

完成生产构建后，可以为当前 Windows 用户安装自动启动任务：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install-autostart.ps1
```

该任务会在登录后以隐藏窗口启动本地服务；如果服务异常退出，会每分钟重试，最多 5 次。需要取消时运行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall-autostart.ps1
```

## 数据不会放在哪里

Windows 上所有个人数据默认只存放在 E 盘：

- `E:\InterviewCopilotData\data\interview-copilot.sqlite`：主数据库
- `E:\InterviewCopilotData\backups\latest.json`：最后一次有效快照
- `E:\InterviewCopilotData\backups\daily-YYYY-MM-DD.json`：最近 30 天的每日快照
- `E:\InterviewCopilotData\ai-config.json`：可选的本地 AI 接口配置

`data/` 和 `backups/` 已被 `.gitignore` 排除，因此推送源码不会意外公开面试记录。

每次写入使用 SQLite 事务；数据库启用 WAL、完整同步和外键约束。网页的“数据保险箱”可以随时导出全部记录，也可以从 JSON 备份恢复。

> 没有任何单机方案能对硬盘物理损坏作出绝对保证。建议每月从“数据保险箱”下载一次完整导出，并另存到个人云盘或移动硬盘。

## 使用 Interview Copilot Skill

Skill 位于 [`skill/interview-copilot`](skill/interview-copilot)。将这个目录复制到 Codex 的个人 skills 目录后，可以这样开始：

```text
使用 $interview-copilot，以面试模式训练我「RAG / Reranker」。
先不要给答案，一次只问一个问题。结束后生成可导入砺答网页的学习结算单。
```

训练结束后，把 `<learning_record>` 中的 JSON 粘贴到网页的“导入学习结算”窗口。

## AI 闯关

点击侧边栏或首页的“开始 AI 闯关”，输入想学的内容即可直接生成关卡。没有配置 API 时使用本地基础出题和评测；在闯关页连接任意 OpenAI 兼容接口后，会自动生成针对主题、难度和既有知识的个性化题目。

API Key 只保存在 E 盘的本地配置文件中，不会进入 Git 仓库。也可以通过环境变量配置：

```text
OPENAI_BASE_URL=https://api.openai.com/v1
OPENAI_API_KEY=...
OPENAI_MODEL=gpt-5-mini
```

## 质量检查

```bash
npm run check
```

该命令依次执行代码检查、数据层测试和生产构建。GitHub Actions 会在每次推送和 Pull Request 中运行同样的检查。

## Docker（可选）

```bash
docker compose up -d --build
```

访问 `http://127.0.0.1:8787`。Compose 使用命名卷保存数据库与备份，升级容器不会删除数据。

## 目录结构

```text
server/                 本地 API、SQLite、自动备份与恢复
src/                    React 学习界面
scripts/                Windows 自动启动与本地服务脚本
skill/interview-copilot Codex Skill v2
data/                   本机数据库（不提交）
backups/                自动快照（不提交）
.github/workflows/      持续集成
```

## License

[MIT](LICENSE)
