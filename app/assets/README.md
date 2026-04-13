# Asset Overview

`app/assets/` 是这个项目的资产根目录。这里的资产分成四类：

- `character/`: 角色是谁，长什么样，怎么说话
- `roles/`: 岗位做什么，目标和职责是什么
- `rooms/`: 办公室和场景图
- `event/`: 看板页里“谁说话 / 说什么 / 出什么按钮 / 跳到哪”

当前这套关联不是“所有东西都在一个 JSON 里互相引用”，而是分成两层：

- 静态资产层：目录、图片、`role-card.json`、`board-core.json`
- 运行时组合层：后端把资产读进 `/api/assets`，前端再根据当前状态决定谁在说话、显示哪个房间、当前任命了谁

## 目录结构

```text
app/assets/
├── character/
│   ├── README.md
│   ├── aniya/
│   │   ├── role-card.json
│   │   └── ...
│   └── conan/
│       ├── README.md
│       └── ...
├── roles/
│   ├── README.md
│   ├── ceo/role-card.json
│   ├── hr/role-card.json
│   └── ...
├── rooms/
│   ├── dispatcher.png
│   ├── strategist.png
│   └── ...
└── event/
    ├── README.md
    └── board-core.json
```

## 关联关系

### 1. `character/` 管“角色身份 + 视觉资源”

每个角色一个目录，例如：

- `character/aniya/role-card.json`
- `character/conan/...`

角色卡主要负责：

- `id`
- `display_name`
- `role_title`
- `summary`
- `office_id`
- `personality_traits`
- `tone`
- `speaking_style`
- `assets`
- `prompt.*`

其中最重要的几条关联是：

- `character/<id>/role-card.json -> id`
  角色主键。前端事件里的 `speaker.character_id` 就是引用这个值。
- `character/<id>/role-card.json -> assets.*`
  资源路径统一写相对 `app/assets/` 的路径，例如 `character/aniya/full-body-001-cutout.png`。
- `character/<id>/role-card.json -> office_id`
  角色和房间的弱关联。它表达“这个角色主要归属哪个办公室”，值应该对应 `rooms/` 的房间 id，例如 `dispatcher`、`researcher`。

注意：

- `character` 不负责定义岗位职责边界。
- 角色目录名用角色 id，不用岗位名。

## 2. `roles/` 管“岗位职责 + Prompt 工作规则”

每个岗位一个目录，例如：

- `roles/ceo/role-card.json`
- `roles/hr/role-card.json`

岗位卡主要负责：

- `id`
- `display_name`
- `role_title`
- `department`
- `summary`
- `responsibilities`
- `tags`
- `prompt.role`
- `prompt.goal`
- `prompt.backstory_seed`
- `prompt.operating_rules`
- `prompt.output_preferences`

注意：

- `roles/` 不放立绘，不放人设语气，不放角色图片。
- `roles/` 只回答“这个岗位应该怎么工作”。

## 3. `rooms/` 管“房间背景”

`rooms/` 里的文件名就是房间 id，例如：

- `rooms/dispatcher.png`
- `rooms/strategist.png`
- `rooms/researcher.png`

这些 id 会被这几处消费：

- 角色卡里的 `office_id`
- 事件里的 `match.office_id`
- 事件按钮里的 `kind = "office"` + `target`
- 前端当前选中办公室 `selectedOfficeId`

也就是说，`room id` 是 Board 场景里最基础的一层 key。

## 4. `event/` 管“Board 交互事件”

当前只有一个事件集：

- `event/board-core.json`

它只管理 `Board` 核心交互，暂时只覆盖：

- `idle`
- `recruit`
- `rooms`

每条事件都有：

- `id`
- `match`
- `speaker`
- `text`
- `buttons`

关键关联字段：

- `match.office_id`
  对应房间 id，例如 `dispatcher`
- `match.office_group`
  不是直接引用文件，而是运行时把房间分成 `core / support`
- `speaker.character_id`
  对应 `character/<id>/role-card.json` 的 `id`
- `speaker.character_id = "appointed_chief"`
  不是静态资产 id，而是运行时特殊值，表示“当前已任命的 CEO”
- `buttons[*].kind = "office"` 时，`target` 对应房间 id
- `buttons[*].kind = "panel"` 时，`target` 对应前端面板 id
- `buttons[*].kind = "action"` 时，`target` 对应前端动作 id

文本支持占位符：

- `{office_label}`
- `{candidate_name}`
- `{candidate_count}`
- `{appointed_chief_name}`

## 真正的组合方式

最容易混淆的是：`character` 和 `role` 之间目前没有一个写死的静态外键。

当前项目的真实关系是：

```text
character asset
  + role asset
  + task context
  -> composed prompt profile
```

也就是：

- `character` 负责角色表达风格、视觉资源、人设事实
- `role` 负责岗位目标、职责边界、输出规则
- 运行时在 `app/services/prompt_composer.py` 里把两者拼起来

对应代码：

- [asset_catalog.py](/home/zdong/multi-agent/app/services/asset_catalog.py:30)
  负责扫描 `character / roles / rooms / event`
- [prompt_composer.py](/home/zdong/multi-agent/app/services/prompt_composer.py:95)
  负责 `character + role -> composed prompt`

所以要记住：

- `character` 和 `role` 是组合关系，不是目录级硬绑定
- `event` 和 `rooms` / `character` 是引用关系
- `appointedChiefId / appointedOfficeCharacterIds` 是运行时状态，不是资产目录里的静态文件

## 加载链路

当前加载顺序是：

```text
app/assets/*
  -> app/services/asset_catalog.py
  -> /api/assets
  -> 前端 state.assetCatalog
  -> Board / Market / Recruit UI
```

具体来说：

1. 后端扫描 `character/`、`roles/`、`rooms/`、`event/`
2. 生成统一的 `assetCatalog`
3. `/api/assets` 返回给前端
4. 前端再用这些数据驱动：
   - 房间导航
   - 招募候选人
   - Board 事件文案
   - speaker 名字牌
   - 角色立绘 / 房间背景

## 新增资产时怎么放

### 新增角色

1. 新建目录：`character/<character_id>/`
2. 放图片资源
3. 增加 `role-card.json`
4. 在 `assets.*` 里写相对 `app/assets/` 的路径
5. 如果要让事件直接引用这个角色，确保 `id` 稳定

### 新增岗位

1. 新建目录：`roles/<role_id>/`
2. 增加 `role-card.json`
3. 补全 `prompt.role / goal / operating_rules / output_preferences`

### 新增房间

1. 在 `rooms/` 下增加图片文件
2. 文件名使用房间 id
3. 前端和事件里统一使用同一个房间 id

### 新增 Board 事件

1. 在 `event/board-core.json` 的 `events` 数组里加新条目
2. 按顺序匹配，越靠前优先级越高
3. `speaker.character_id` 只能写真实角色 id，或者运行时特殊值 `appointed_chief`

## 一句话理解

这套资产关联可以理解成：

- `character` = 这个人是谁
- `role` = 这个岗位要干嘛
- `room` = 这个人站在哪
- `event` = 现在轮到谁说什么，并给用户哪些按钮

它们不是一个大而全的单表，而是通过 `id / room id / runtime state` 在运行时拼起来的。
