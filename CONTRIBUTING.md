# 维护 ElectronDesigner

从[安装与常用命令](README.md#从源码开发)开始。修改主进程、预加载脚本或模板后，重启开发进程。提交前用 `pnpm run format` 整理格式，再运行 `pnpm run check`。

## 保护用户项目

- 打开项目时只读取数据。保存失败、取消和磁盘冲突都要保留手写代码、换行及事件绑定。异步保存成功后，只标记实际写入的版本。
- 保留沙箱与上下文隔离。IPC 只接受目标窗口的主框架。预加载脚本逐项暴露操作，禁止开放通用文件写入、任意命令执行和原始 IPC 对象。
- 一次拖动只应产生一条撤销记录。仅在窗口、顺序和其他控件都未变化时，才可向 `commit` 传单个控件。改动交互性能时[对照两个构建](docs/PERFORMANCE.md)，保留慢样本。

## 协作与中文事件

- `src/assistant/` 负责方案变换、布局提示、对比合并和交接任务。`desktop/agents.cjs` 负责发现和启动受限命令行工具。`window/designer.cjs` 是给独立项目用的入口。保持方案格式和控件模型只有一份校验实现。
- 改动技能时同步检查仓库与 `window/` 下的 `.agents/skills/` 和 `.claude/skills/`。保留两种工具的项目入口。补充字段时更新 `window/ASSISTANT.md`、[协作指南](docs/AI.md)和对应测试。修改问候卡片后，基于新版本复核 `examples/HelloWindow/night.plan.json`，确认界面与清零事件仍配套。
- 方案预览只能解析数据和源码。不要在审阅时导入用户模块、执行事件或启动模型服务。既要验证成功流程，也要覆盖过期版本、用户取消、并行修改、重叠冲突、保留手写代码、撤销和关闭退出。测试禁止使用真实账户、改写系统剪贴板或传出项目。
- 用 `pnpm run test:e2e` 验证开发版。再运行 `pnpm run package:all` 与 `pnpm run test:packaged`，核对成品能离开源码独立运行，且不带开发工具和用户备份。测试替代外部客户端时请明确标注，记录真实服务还未验证的部分。

## 增加控件

在 `window/src/model.js` 定义控件，把最常用的事件排在第一位，供双击生成代码。用 `KitNode.vue` 共用设计和运行外观。检查设计时的选择与拖动、预览时的交互和运行时的中文事件。核对浅色及深色外观、键盘焦点、禁用状态和中文无障碍名称。

用旅行清单或独立示例展示新行为。修改可保存的属性或中文 API 时更新[项目格式](docs/FORMAT.md)。不兼容的改动需说明版本号、旧项目处理方式和数据恢复办法。

## 验证与交付

- 变更模板依赖后执行 `pnpm --dir window install --lockfile-only`。用 `node scripts/demo.mjs <仓库外的父目录> <新项目名>` 生成项目，在新目录执行 `pnpm install --frozen-lockfile` 和 `pnpm run package`。移出产物再独立启动。
- [桌面验收](docs/VERIFICATION.md)覆盖从拖入按钮、双击写事件到独立启动的完整流程。无显示器的 Linux 主机可在打包后使用 `xvfb-run -a -s '-screen 0 1536x1016x24' dbus-run-session -- pnpm run test:packaged`，系统依赖见[工作流](.github/workflows/electron-desktop.yml)。
- 运行 `pnpm run package:all`、`pnpm run archive` 和 `pnpm run test:archives`，核对从 ZIP 解压后的三款程序。归档必须保留中文目录、隐藏技能和 macOS 符号链接。更新账本时保留独立版的 `dataId`，验证旧数据可读、新项目隔离、存档冲突不会覆盖和未保存输入的关闭保护。不得将实测账目或登录信息打进应用。
- 更换图标时修改 `assets/*.svg`，安装 Inkscape 和 ImageMagick 后执行 `pnpm run icons`。
- 可执行包、录屏、用户项目和本机配置保存在仓库外。公开发布、证书签名、版本标签和合并需另行决定。
