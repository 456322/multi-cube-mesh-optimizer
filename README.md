# 多 Cube 网格快速渲染插件

这是一个用于优化 Blockbench 大量 Cube 模型视口性能的插件。

插件会在优化开启时，把大量 Cube 的预览渲染合并为更少的 three.js 代理网格；当用户选择、编辑、撤销、切换可见性或进入部分工具模式时，再按需恢复原生 Cube，尽量兼顾浏览流畅度和编辑手感。

当前版本：`1.3.0`

## 下载与安装

推荐使用发布页中的正式版文件：

```text
https://github.com/456322/multi-cube-mesh-optimizer/releases/download/v1.3.0/multi_cube_mesh_optimizer.js
```

也可以下载仓库中的：

```text
multi_cube_mesh_optimizer.js
```

在 Blockbench 中选择：

```text
文件 > 插件 > 从 URL 安装插件
```

或：

```text
文件 > 插件 > 从文件加载插件
```

然后填入 URL 或选择下载好的 JS 文件。

## 适用场景

- Cube 数量很多，普通查看或旋转视角明显卡顿。
- 大纲、UV 面板、选择高亮或鼠标悬停造成额外卡顿。
- 需要在大型 Cube 模型上继续进行选择、移动、缩放、旋转、隐藏显示、撤销重做等操作。

插件主要优化对象是 Blockbench 的 `Cube` 元素。`Mesh` 元素不会进入 MCMO 的代理渲染层。

## 主要功能

- 将大量 Cube 合并为更少的代理 Mesh，降低 three.js 场景遍历、矩阵更新和 draw call 压力。
- 默认使用内部面剔除，减少被完全遮挡的面。
- 查看态隐藏或脱离原生 Cube mesh，避免原生 Cube 和代理 Mesh 重叠渲染。
- 点击代理后按需恢复对应 Cube，继续使用 Blockbench 原生编辑能力。
- 支持移动、缩放、旋转工具下的选择与编辑同步。
- 加强撤销、重做、隐藏、显示、贴图变化和工具切换后的代理重建。
- 动画模式支持代理跟随骨骼，并适配洋葱皮显示。
- UV 面板默认使用性能模式；需要完整原生 UV 面板时可以一键启用。
- 包含 Blockbench 4.12 相关兼容处理。

## 状态按钮

安装后，插件会在 Blockbench 顶部状态栏的帧率显示附近添加小按钮：

- 魔棒：优化当前模型。
- 刷新：重建优化 Mesh。
- 撤回：恢复原生 Cube 渲染。
- 雪花：切换 UV 面板性能模式。

绿色状态表示优化已启用；橙色通常表示拾取索引或代理网格正在重建。

## 设置说明

设置窗口已经按正式版整理为四类：

- 推荐配置：合并方式、分块方式、动画代理、是否合并隐藏 Cube。
- 编辑与选择：编辑操作模式、恢复层级、点击代理恢复、编辑后自动重建。
- 视图与面板：UV 面板性能模式、导航时隐藏辅助层、大纲冻结。
- 高级与诊断：导航降低分辨率、撤销重做视觉缓存、诊断日志。

大多数情况下建议保持默认设置。遇到具体问题时可以优先调整：

- 选择或编辑不跟手：保持“编辑操作模式”为“流畅优先”。
- UV 面板卡顿：关闭“启用原生 UV 面板”，使用性能模式。
- 大模型撤销后重建慢：保持“撤销重做视觉缓存”开启。
- 需要反馈性能问题：临时开启“输出诊断日志”，查看控制台中的 `[MCMO] render audit`。

## 构建方式

插件源码拆分在 `mcmo_src/` 中，生成文件为 `multi_cube_mesh_optimizer.js`。

构建命令：

```bash
node mcmo_build.mjs
```

检查命令：

```bash
npm run test
```

`npm run test` 会重新构建插件，并对生成后的 `multi_cube_mesh_optimizer.js` 执行语法检查。

## 源码结构

```text
mcmo_src/
  00_header.js
  01_core_utils.js
  02_ui_freeze.js
  03_precision_tools.js
  04_navigation.js
  05_async_pick.js
  06_edit_transform.js
  07_mesh_runtime.js
  08_model_lifecycle.js
  09_ui_actions.js
  10_plugin_register.js
```

请优先修改 `mcmo_src/` 中的源码，然后运行构建脚本。不要直接长期维护生成后的 `multi_cube_mesh_optimizer.js`。

## 已知注意事项

- 插件优先优化 Cube，不支持把 Mesh 元素并入代理渲染层。
- 超大模型首次优化或完整重建仍然可能需要等待。
- 复杂撤销重做、频繁隐藏显示、UV 大量框选仍建议保留模型备份后测试。
- 如果优化后代理 Mesh 数仍然很高，通常说明模型使用了大量材质或贴图分桶，需要结合控制台诊断信息继续分析。

## 许可证

本项目使用 MIT License 开源。
