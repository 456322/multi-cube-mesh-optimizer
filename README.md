# MCMO 2.2 · 多 Cube 模型优化器

MCMO 为大型 Cube 模型缓存 WebGL 顶点和索引缓冲区，保留 Blockbench 原生对象，方便继续使用编辑工具和其他插件。

**2.2 更新**　拖动 UV 时只更新选中的 Cube。全选符合条件的盒式 UV 时，GPU 实时预览偏移，松手后统一写回。此版本还优化了模式切换、绘画悬停与拖笔、界面分隔线拖动，以及带定位器的 GeckoLib 模型在编辑和动画模式下的预览。

[下载插件](https://raw.githubusercontent.com/456322/multi-cube-mesh-optimizer/main/multi_cube_mesh_optimizer.js) · [操作支持清单](mcmo_src/SUPPORTED_OPERATIONS.md) · [使用与兼容说明](mcmo_src/COMPATIBILITY.md) · [旧版 1.3.0](https://github.com/456322/multi-cube-mesh-optimizer/releases/tag/v1.3.0)

## 安装与启用

1. 打开 Blockbench 的 **文件 → 插件**，选择 **从文件加载插件**，加载下载的 `multi_cube_mesh_optimizer.js`。也可选择 **从 URL 安装插件**，粘贴下方的链接。
2. 打开模型或动画，在 **工具** 菜单中选择 **优化多 Cube 模型与动画**。首次从 1.x 更新后需要为当前项目重新启用。
3. 在状态栏查看已缓存的 Cube 数量。需要关闭时选择 **恢复原生渲染与面板**。

```text
https://raw.githubusercontent.com/456322/multi-cube-mesh-optimizer/main/multi_cube_mesh_optimizer.js
```

链接跟随 `main` 分支更新。独立仓库和工具合集中的 MCMO 是同一插件，安装其中一份即可。

## 主要功能

| 场景 | 优化内容 |
| --- | --- |
| 旋转、平移和缩放视角 | 复用 VBO 和绘制批次，按视锥排除屏外区域，减少悬停检测和面板刷新 |
| 选择和编辑 | 优化单选、组选、全选、视口框选、Ctrl+D 复制、批量删除，以及移动、旋转、缩放和拉伸预览 |
| 缩放模型 | 在兼容选区上用 GPU 预览倍率和中心，确认时一次写回模型与 UV |
| 拖动 UV | 按帧更新选区，保留原生吸附和撤销。单视口、单张静态贴图的兼容盒式 UV 全选可用 GPU 预览 |
| 大纲、UV 和时间轴 | 减少重复节点和屏外元素更新，保留原生选择与编辑操作 |
| 绘画中的 UV 覆盖 | Canvas 批绘未选中的标准 Cube 线框，选中面和自定义面行为保留原生 Vue |
| 绘画、动画、显示调整和姿势 | 复用兼容的模型几何和骨骼变换，跟随原生工具和动画求值 |

**按视角变化调度渲染** 默认关闭，视口静止时沿用 Blockbench 的绘制节奏。需要降低空闲负载时可在 **工具 → 多 Cube 优化器设置** 打开。

## 兼容性

支持 Blockbench 4.12.0 及以上。绘画 UV 线框优化只接管标准 Cube 面，Mesh、盒式 UV 和自定义面继续由 Blockbench 原生模板绘制。

## 基岩版实体缩放

在编辑模式按 **Ctrl+A**，打开 **变换 → 缩放模型**。标题旁显示 **MCMO · GPU 预览** 时，拖动只更新预览参数。显示 **MCMO · 原生** 时，悬停可查看原因。

预览时贴图跟随形状缩放，应用后 Blockbench 会重新计算盒式 UV，贴图位置可能改变。大模型创建撤销快照和最终提交时仍可能短暂停顿。

## 构建

使用 Node.js 在本目录执行以下命令。生成的单文件插件可以直接加载到 Blockbench。

```bash
node mcmo_build.mjs
```

源码位于 [mcmo_src/vbo](mcmo_src/vbo)。修改源码后请重新构建，并同时提交生成的 `multi_cube_mesh_optimizer.js`。

## 验证

`npm test` 会重新构建插件并检查语法。若要运行桌面端回归测试，请准备 Node.js 22.4 或更新版本，以及一份已安装依赖并构建好 Electron 应用的 Blockbench 源码。将下方的路径换成该源码目录。

```bash
node mcmo_electron_smoke.mjs --source /path/to/blockbench --headless
node mcmo_electron_smoke.mjs --source /path/to/blockbench --headless --uv-drag-only
```

测试使用隔离的临时配置和程序生成的模型，覆盖视口、选择、变换、绘画、动画和面板。基岩版缩放用例通过键盘和鼠标事件操作主视口，统计滑块输入到 WebGL 提交的时间。显示器实际呈现时间没有计入。

## 许可证

[MIT](LICENSE)
