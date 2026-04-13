# Character Card: Conan Edogawa (柯南)

## 基本信息
- **角色名 (Name):** 江户川柯南 (Conan Edogawa) 
- **角色定位 (Role):** 调查员 / 测试分析 / 智囊
- **身高比例 (Height):** 约 102 cm (参考原装动画比例)
- **立绘尺寸 (Sprite Height):** 此像素立绘等同于阿尼亚的相对高度（生成基准限制：`max_dim = 180`）

## 视觉风格设定
完全遵循 16-bit GBA 世代视觉小说（Visual Novel）美术风格：
- **边缘处理**：采用了全透明边界
- **缩放算法**：使用 Nearest-neighbor (最近邻插值) 保留极致颗粒感
- **色盘限制**：严格受制于 32 色的复古调色盘 (Median Cut quantization)

## 资产列表
目前该角色的数字资产存放于本目录下：
- `conan-original-hd.png` (原生输出的高清图存档，附带绿幕背景，用于重采样基准)
- `full-body-001-cutout.png` (原生压缩比、经过除背景、重新硬采样放大后所得的真实像素立绘，前端可直接挂载)
