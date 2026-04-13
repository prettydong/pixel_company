# Character Assets

`character/` 目录只管理角色，不管理岗位。

约定：
- 每个角色一个二级目录：`character/<character_name>/`
- 目录名使用角色名，不使用岗位名
- 每个角色目录推荐增加 `role-card.json`，用来定义角色身份、人设特质和资源映射
- 角色资产文件使用通用类型命名，例如：
  - `full-body-001.jpg`
  - `portrait-001.png`
  - `avatar-001.png`
  - `sprite-001.png`

示例：
- `character/mina/full-body-001.jpg`
- `character/leon/full-body-001.jpg`
- `character/aniya/role-card.json`

岗位语义保存在 `app/assets/roles/`，不应写进角色目录名、资源文件名或资产路径。

补充约定：
- `role-card.json` 内的资源路径统一写相对 `app/assets/` 的相对路径
- 浏览器访问时再映射为 `/static/assets/...`
- `character` 负责人设、语气和视觉资源
- `role` 负责岗位目标、职责边界和工作规则
- 最终运行时 Prompt 由 `character + role + task context` 组合而成
