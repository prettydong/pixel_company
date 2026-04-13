# Multi-Agent Local Console

一个给单人使用的本地多智能体控制台。

当前前端已经改成：

- 模块化单页应用
- 像素风卡通控制台
- `Board / Control / Artifacts` 三个视图

已记录的前端硬约束：

- 保持单页应用
- 保持单屏工作台
- 默认不出现整页纵向滚动
- 滚动只允许发生在任务列表、日志、报告和 artifact 等局部面板

当前版本采用：

- `JSON artifacts` 持久化运行状态
- `Starlette + uvicorn` 提供本地 API 和静态 SPA 页面
- 前端通过 `2s` 轮询 API 感知 agent 执行进度
- 任务主模型已经收口成 `Task -> Plan -> Run`
- 可切换 `mock runner`，先把控制台跑通，再接真实 `CrewAI`
- 支持开发模式拆分成 `API 服务` 和 `Web 开发服务`
- `Web 开发服务` 会监控 `app/web/` 和 `app/assets/` 变更并自动刷新页面
- 静态资源物理目录统一放在 `app/assets/`，浏览器访问路径仍保持 `/static/assets/*`

## 开发手册

- 见 [docs/development-manual.md](/home/zdong/multi-agent/docs/development-manual.md)

## 资产角色卡

- `app/assets` 里的角色设定与资源规范见 [docs/asset-role-cards.md](/home/zdong/multi-agent/docs/asset-role-cards.md)

## 后端说明

- 角色卡与 CrewAI prompt 结构见 [docs/backend-role-cards.md](/home/zdong/multi-agent/docs/backend-role-cards.md)

## 运行方式

### 1. Mock 模式

适合先确认 UI、轮询和 artifact 流程是否正常。

```bash
USE_MOCK_RUNNER=true ./venv/bin/python main.py
```

浏览器打开 `http://127.0.0.1:8000`

### 2. 真实 CrewAI 模式

需要在 `.env` 里配置好：

- `OPENAI_API_BASE`
- `OPENAI_API_KEY`
- `OPENAI_MODEL_NAME`

然后运行：

```bash
USE_MOCK_RUNNER=false ./venv/bin/python main.py
```

### 3. 开发模式：API 和前端分开跑

后端 API：

```bash
USE_MOCK_RUNNER=true ./venv/bin/python main.py --mode api --reload
```

前端开发服务：

```bash
./venv/bin/python main.py --mode web --reload --api-base http://127.0.0.1:8000
```

浏览器打开：

```text
http://127.0.0.1:3000
```

这个模式下：

- 后端只提供 `/api/*`
- 前端从独立 Web 服务读取静态资源
- 修改 `app/web/*.html`、`app/web/*.css`、`app/web/js/*.js` 或 `app/assets/**` 后，页面会自动刷新

### 4. 一条命令同时启动两边

```bash
USE_MOCK_RUNNER=true ./venv/bin/python main.py --mode dev
```

默认端口：

- API: `http://127.0.0.1:8000`
- Web: `http://127.0.0.1:3000`

## API

- `GET /api/meta`
- `GET /api/app-state`
- `PUT /api/app-state`
- `DELETE /api/app-state`
- `GET /api/tasks`
- `POST /api/tasks`
- `GET /api/tasks/{task_id}`
- `POST /api/tasks/{task_id}/plan`
- `POST /api/tasks/{task_id}/approve`
- `POST /api/tasks/{task_id}/cancel`
- `GET /api/tasks/{task_id}/runs`
- `GET /api/runs`
- `POST /api/runs`
- `GET /api/runs/{job_id}`

## Artifact 目录

任务事实层会写到：

```text
artifacts/tasks/<task_id>/
├── task.json
├── plan.json
├── approval.json
├── timeline.jsonl
└── runs/
    └── index.json
```

每次运行都会写到：

```text
artifacts/runs/<job_id>/
├── request.json
├── status.json
├── result.json
├── report.md
├── events.jsonl
└── steps/
    ├── dispatcher.md
    ├── strategist.md
    ├── researcher.md
    ├── producer.md
    └── reviewer.md
```

工作台本地状态会额外写到：

```text
artifacts/app-state.json
```
