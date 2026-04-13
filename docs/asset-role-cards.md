# Asset 角色卡规范

## 目的

- 在 `app/assets` 层把角色卡拆成 `character` 和 `role` 两类资产。
- 让前端展示、资源管理和后端 Prompt 组合共享同一套上游事实来源。
- 明确区分“角色是谁”和“岗位要做什么”。

## 三层概念

### 1. Character Asset Card

- 存放位置：`app/assets/character/<character_id>/role-card.json`
- 职责：定义角色身份、人设特质、语气、视觉资源和 Prompt 风格种子。
- 关注点：`这个人是谁、怎么说话、长什么样`。

### 2. Role Asset Card

- 存放位置：`app/assets/roles/<role_id>/role-card.json`
- 职责：定义岗位目标、职责边界、工作原则和输出偏好。
- 关注点：`这个岗位负责什么、怎么工作、要交付什么`。

### 3. Prompt RoleCard

- 存放位置：`app/services/role_cards.py`
- 职责：CrewAI 当前运行时实际消费的 `RoleCard`。
- 这是执行层配置，不是资产层事实源。

## 组合关系

最终 Prompt 的来源不是单张卡，而是三层组合：

- `character asset`
- `role asset`
- `runtime task context`

组合原则：

- 最终 `role`：优先来自 `role.prompt.role`
- 最终 `goal`：优先来自 `role.prompt.goal`
- `backstory`：由角色层人设 + 岗位层职责背景拼接
- `operating_rules`：角色层约束 + 角色禁忌 + 岗位层工作规则合并
- `output_preferences`：岗位输出要求 + 角色语气要求合并

## 目录约定

```text
app/assets/
├── character/
│   └── aniya/
│       ├── role-card.json
│       ├── full-body-001-cutout.png
│       ├── full-body-002-cutout.png
│       └── aniya-original-hd.png
└── roles/
    ├── ceo/
    │   └── role-card.json
    ├── hr/
    │   └── role-card.json
    └── researcher/
        └── role-card.json
```

资源路径规则：

- JSON 内所有资源路径统一写相对 `app/assets/` 的相对路径
- 不写 `/static/assets/...`
- 浏览器层再映射成 `/static/assets/<relative_path>`

## Character Asset Card 字段

### 必填字段

- `id`
- `display_name`
- `role_title`
- `office_id`
- `personality_traits`
- `summary`
- `assets.full_body`

### 推荐字段

- `internal_name`
- `team`
- `ui_label`
- `accent`
- `archetype`
- `tone`
- `speaking_style`
- `motivations`
- `taboos`
- `skills`
- `responsibilities`
- `strengths`
- `weaknesses`
- `tags`
- `assets.portrait`
- `assets.source`
- `prompt.role`
- `prompt.goal`
- `prompt.backstory_seed`
- `prompt.operating_rules`
- `prompt.output_preferences`

### 角色层职责边界

- `character.role_title` 主要是展示定位，不再等于最终运行时岗位定义
- 角色卡负责保留人设和表达风格
- 角色卡不应独自承担完整岗位语义

## Role Asset Card 字段

### 必填字段

- `id`
- `display_name`
- `role_title`
- `summary`
- `responsibilities`
- `prompt.role`
- `prompt.goal`
- `prompt.operating_rules`
- `prompt.output_preferences`

### 推荐字段

- `department`
- `tags`
- `prompt.backstory_seed`
- `status`
- `version`
- `notes`

### 岗位层职责边界

- `role` 负责岗位目标、职责和工作规则
- `role` 不负责角色外观、立绘、语气和陪伴感
- 一个 `role` 默认可以与多个 `character` 自由组合

## 后端消费

后端新增组合服务：

- `app/services/prompt_composer.py`
- `load_character_asset_card(character_id)`
- `load_role_asset_card(role_id)`
- `compose_prompt_profile(character_id, role_id)`
- `compose_role_card(character_id, role_id)`

当前阶段：

- 新组合层已可产出运行时 `RoleCard`
- 现有固定 5-step 流程仍保留在 `app/services/role_cards.py`
- 不在这一步强制把 `JobRunner` 改成动态组合驱动

## 前端消费

- 前端可读取 `character` 卡做展示和资源映射
- 前端可读取 `role` 卡做岗位清单、组合选择或资产市场展示
- 人才市场允许直接编辑 `role` 卡中的岗位字段和 `prompt.*` 字段
- 前端不应直接把整份 JSON 原样展示成 Prompt

## 校验规则

- 每张 `role-card.json` 必须是合法 JSON
- `id` 必须与目录名一致
- `character.assets.*` 中声明的路径必须存在
- 路径必须是相对路径，不能写绝对路径或 `/static/assets/...`
- `role.prompt.*` 必须能提供完整岗位语义

## 示例

参考示例：

- [app/assets/character/aniya/role-card.json](/home/zdong/multi-agent/app/assets/character/aniya/role-card.json)
- [app/assets/roles/ceo/role-card.json](/home/zdong/multi-agent/app/assets/roles/ceo/role-card.json)

最小角色卡骨架：

```json
{
  "id": "character_id",
  "display_name": "角色名",
  "role_title": "角色展示定位",
  "office_id": "dispatcher",
  "personality_traits": ["标签1", "标签2"],
  "summary": "一段简短角色摘要。",
  "assets": {
    "full_body": "character/character_id/full-body-001.png"
  }
}
```

最小岗位卡骨架：

```json
{
  "id": "ceo",
  "display_name": "CEO",
  "role_title": "首席执行官",
  "summary": "一段简短岗位摘要。",
  "responsibilities": ["职责 1", "职责 2"],
  "prompt": {
    "role": "CEO / Dispatcher",
    "goal": "把客户需求拆成清晰的内部执行任务。",
    "operating_rules": ["规则 1"],
    "output_preferences": ["偏好 1"]
  }
}
```
