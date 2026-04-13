# Role Assets

`roles/` 目录只管理职位卡，不管理具体角色立绘。

约定：
- 每个职位一个二级目录：`roles/<role_id>/`
- 每个职位目录至少包含 `role-card.json`
- 职位卡定义岗位目标、职责边界、工作原则和输出偏好
- 职位卡不负责角色语气、人设和视觉资源，这些归 `character/` 管

最终运行时 Prompt 的来源是：
- `character/<character_id>/role-card.json`
- `roles/<role_id>/role-card.json`
- 当前任务上下文

也就是 `character + role + task context`。
