# Character Assets

`character/` 目录只管理角色，不管理岗位。

约定：
- 每个角色一个二级目录：`character/<character_name>/`
- 目录名使用角色名，不使用岗位名
- 角色资产文件使用通用类型命名，例如：
  - `full-body-001.jpg`
  - `portrait-001.png`
  - `avatar-001.png`
  - `sprite-001.png`

示例：
- `character/mina/full-body-001.jpg`
- `character/leon/full-body-001.jpg`

岗位分配应保存在前端状态、配置文件或角色映射表中，不应写入资产路径。
