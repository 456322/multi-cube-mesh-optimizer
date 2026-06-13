# 多 Cube 网格快速渲染插件

这是一个用于优化 Blockbench 大量 Cube 模型视口性能的插件。

插件会在优化开启时，把大量 Cube 的预览渲染合并为更少的 three.js 网格，并在用户选择、编辑、撤销、切换可见性、UV 面板显示等操作中按需恢复原生 Cube，以尽量兼顾流畅度和编辑体验。

当前版本：`1.3Beta`

## 当前状态

`1.3Beta` 是测试版快照，主要用于实际模型测试、参数调整、配置项整理和插件描述完善。

这个版本已经完成基础开源整理，但仍建议在复杂模型上保留备份后再使用。

## 主要功能

- 合并大量 Cube 的视口预览，减少原生元素渲染压力。
- 选中或编辑 Cube 时按需恢复原生 Cube。
- 使用异步选择索引处理优化网格上的 Cube 选择。
- 降低拖动视角、编辑变换和部分状态刷新时的额外卡顿。
- 针对撤销、重做、隐藏、显示和工具切换做同步保护。
- 优化 UV 面板在显示全部元素时的静态绘制逻辑。
- 包含 Blockbench 4.12 相关兼容处理。

## 安装方式

下载或复制仓库中的：

```text
multi_cube_mesh_optimizer.js
```

然后在 Blockbench 中选择：

```text
文件 > 插件 > 从文件加载插件
```

选择这个 JS 文件即可。

## 使用说明

安装后可以在 Blockbench 顶部状态区域找到插件按钮。

建议流程：

1. 打开 Cube 数量较多的模型。
2. 点击插件按钮开启优化。
3. 如果编辑、撤销、隐藏显示或 UV 操作后发现显示状态异常，可以手动触发重建。
4. 大量选择 Cube 时，UV 面板可能会进入限制显示或优化显示状态，这是为了避免面板生成过多 DOM 元素。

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

- 当前主要优化对象是 Cube，不以 Mesh 元素为优化目标。
- 复杂模型、频繁撤销重做、隐藏显示切换和 UV 面板显示全部元素时仍需要重点测试。
- 这是测试版，插件逻辑会继续根据实际模型表现调整。

## 许可证

本项目使用 MIT License 开源。
