# 后端角色卡说明

## 目的

- 把 CrewAI 使用的角色 prompt 从执行器里拆出来，沉淀成可维护的角色定义。
- 明确区分资产层事实来源和运行时执行配置。
- 为后续 `character + role` 动态组 Prompt 做准备，但不一次性打穿当前流程。

## 文件位置

- 资产层规范：`docs/asset-role-cards.md`
- 当前固定运行时角色卡：`app/services/role_cards.py`
- 新组合服务：`app/services/prompt_composer.py`
- 执行器入口：`app/services/job_runner.py`

## 当前结构

### 1. `RoleCard`

- 对应 CrewAI `Agent` 的 `role / goal / backstory`
- `operating_rules` 和 `output_rules` 会被拼进 `backstory`
- 当前固定 5-step 流程继续直接消费这层

### 2. `StepDefinition`

- 定义步骤 `id / label / progress / expected_output`
- 定义当前步骤的任务提示词渲染函数 `prompt_renderer`

### 3. `prompt_composer`

- 负责读取 `character` 资产卡
- 负责读取 `role` 资产卡
- 负责把两者合成为 `ComposedPromptProfile`
- 可进一步转成运行时 `RoleCard`

## 新约定

- `character` 负责人设、语气、禁忌和视觉资源
- `role` 负责岗位目标、职责边界和工作规则
- 运行时最终 prompt 来源应理解为：`character + role + task context`
- 当前 `app/services/role_cards.py` 仍保留固定岗位定义，不立即废弃
- 当前 `job_runner.py` 仍按固定步骤运行，不强制接入动态组合

## 组合规则

`app/services/prompt_composer.py` 采用这些规则：

- 最终 `role`：来自 `role.prompt.role`
- 最终 `goal`：来自 `role.prompt.goal`
- `backstory`：拼接角色层摘要、性格、语气、动机与岗位层摘要、职责、岗位种子
- `operating_rules`：合并角色层规则、角色禁忌和岗位层规则
- `output_rules`：合并岗位输出偏好、角色输出偏好和角色语气约束

## 修改方式

- 改人设、语气、视觉资源：改 `app/assets/character/*/role-card.json`
- 改岗位目标、职责、工作原则：改 `app/assets/roles/*/role-card.json`
- 改当前固定流程步骤说明：改 `app/services/role_cards.py` 里的 `StepDefinition`
- 要把固定流程切到动态组合：后续让 `job_runner.py` 消费 `compose_role_card(...)`

## 当前阶段结论

- 资产层已经支持 `character` 和 `role` 分离
- 后端已经支持把两层合成为可执行 `RoleCard`
- 现有运行时暂时保持稳定，不做破坏式替换
