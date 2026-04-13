# Board Event Assets

`event/` 目录用于存放看板页的交互事件定义。当前分成两层：
- `board-core.json`：办公室、招募、房间切换
- `board-task.json`：总裁办任务生命周期（Task / Plan / Run）

## 当前文件
- `board-core.json`
- `board-task.json`

## 事件文件结构
- 顶层字段：
  - `version`
  - `event_set`
  - `events`
- 每条事件字段：
  - `id`
  - `match`
  - `speaker`
  - `text`
  - `buttons`

## `match`
- `panel_id`: `idle | recruit | rooms | queue | compose | mission | feed | report`
- `office_id`: 具体房间 id，可省略
- `office_group`: `core | support | any`
- `appointed_chief`: `true | false | "any"`
- `office_empty`: `true | false | "any"`
- `has_selected_run`: `true | false | "any"`
- `has_active_task`: `true | false | "any"`
- `has_active_run`: `true | false | "any"`
- `task_status`: `draft | planning | awaiting_approval | approved | running | done | failed | cancelled | missing | any`
- `plan_status`: `missing | generating | ready | superseded | any`
- `selected_task_id`: 具体 task id，或 `any`
- `selected_plan_id`: 具体 plan id，或 `any`

首条命中即生效，事件数组顺序就是优先级。

## `speaker`
- `type`: `lead | character`
- `character_id`: 当 `type = character` 时使用
- `fallback_name`: 运行态角色不存在时兜底显示

约定：
- `lead` 表示当前看板娘阿尼亚
- `character_id = "appointed_chief"` 表示运行态当前已任命的 CEO
- `character_id = "appointed_office_character"` 表示当前房间里已任命的角色

## `buttons`
- `label`
- `kind`: `panel | action | office | recruit_nav`
- `target`

这些按钮会直接映射到前端现有交互：
- `panel -> data-task-panel-id`
- `action -> data-action`
- `office -> data-office-id`
- `recruit_nav -> data-recruit-nav`

当前招募任命统一使用：
- `appoint-selected-office-character`

## 文本占位符
- `{office_label}`
- `{candidate_name}`
- `{candidate_count}`
- `{appointed_chief_name}`
- `{appointed_office_character_name}`
- `{task_topic}`
- `{plan_headline}`
- `{task_status_label}`
- `{plan_status_label}`
