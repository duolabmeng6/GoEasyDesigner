---
name: electron-designer
description: 在 GoEasyDesigner 的 ElectronDesigner 分支里新建或接手窗口应用，设计界面、编写中文事件、预览并检查项目。用户提出桌面应用的功能或布局需求时使用。
---

先识别目标目录。用户指定了包含 `designer.cjs` 的应用时，进入该目录并按照其中的 `ASSISTANT.md` 工作。新应用放到用户指定位置，未指定时用仓库外的相邻目录。保留已有应用和模板。

## 从本仓库新建窗口

1. 使用仓库锁定的 Node.js 和 pnpm 工具链。首次准备依赖执行 `pnpm install --frozen-lockfile`，再执行 `pnpm run build:window`。仅生成项目和检查方案不需要启动 Electron。
2. 执行 `node scripts/demo.mjs <父目录> <应用名> blank`。需要沿用问候或旅行模板时把 `blank` 换为 `hello` 或 `gallery`。若目录已存在，先核对用户要编辑的是哪个应用。
3. 在生成的目录执行 `node designer.cjs inspect` 和 `node designer.cjs catalog`。阅读 `ASSISTANT.md`、设计和事件源码，确认版本、控件名、父容器及导出。将用户需求写成一个包含界面和中文事件的方案。保留现有手写逻辑。
4. 用 `node designer.cjs preview plan.json` 检查改动，再用 `node designer.cjs render plan.json` 查看离线界面。检查拥挤、控件遮挡和文字截断，修改后重新验证。用 `node designer.cjs propose plan.json` 交给编辑器审阅。
5. 用户授权直接修改时可用 `node designer.cjs apply plan.json` 写入，并用 `node designer.cjs check` 复核。说明备份路径和需要实际运行验证的行为。保留用户的并行改动，遇到版本变化重新读取。
6. 若任务针对编辑器、模板或控件库本身，遵循根目录 `CONTRIBUTING.md` 和 `docs/FORMAT.md`，核对生成项目和独立交付。仅在授权范围内运行可信项目，不发布、不发送项目内容到外部服务。
