# 后端角色卡说明

## 目的

- 把 CrewAI 使用的角色 prompt 从执行器里拆出来，沉淀成可维护的“角色卡”。
- 让角色设定、人设、工作原则、输出要求和步骤任务分离，后续调整提示词时不需要改执行逻辑。

## 文件位置

- 角色卡与步骤定义：`app/services/role_cards.py`
- 执行器入口：`app/services/job_runner.py`

## 结构

- `RoleCard`
  - 对应 CrewAI `Agent` 的 `role / goal / backstory`
  - `operating_rules` 和 `output_rules` 会被拼进 `backstory`
- `StepDefinition`
  - 定义步骤 `id / label / progress / expected_output`
  - 定义当前步骤的任务提示词渲染函数 `prompt_renderer`

## 当前约定

- 一个角色卡对应一个固定岗位：`dispatcher / strategist / researcher / producer / reviewer`
- 一个步骤当前绑定一个角色卡
- 角色卡负责“这个角色是谁、怎么工作”
- 步骤定义负责“这个角色这一步具体要做什么”

## 后续修改方式

- 如果要改人设、语气、工作原则：改 `RoleCard`
- 如果要改某一步的任务说明、上下文拼接、交付要求：改对应 `StepDefinition` 的 `prompt_renderer`
- 如果要新增岗位或新增流程步骤：先加 `RoleCard`，再加 `StepDefinition`，最后让 `job_runner.py` 消费新的定义
