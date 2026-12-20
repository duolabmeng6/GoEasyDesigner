---
name: electron-designer
description: 编辑 ElectronDesigner 窗口项目的 design.json 和 event.js。用户要求设计界面、调整控件、写中文事件、修复绑定或接手这个项目时使用。
---

在包含 `designer.cjs` 的项目根目录工作。阅读 `ASSISTANT.md`，运行 `node designer.cjs inspect`，核对交接任务里的 `base`。若不一致，先确认目标目录和新版本，再读取 `design.json` 与 `event.js`。只使用 `node designer.cjs catalog` 中的控件和项目 `api.js` 中的接口。

把用户需求做成一份同时包含界面和事件的方案。保留现有逻辑，逐项核对控件名、父容器和事件导出。用未占用的临时文件保存方案。下文用 `plan.json` 代表这个文件，用 `node designer.cjs preview plan.json` 校验。检查布局警告。改界面时用 `node designer.cjs render plan.json` 生成仅含设计的本地 HTML，有浏览器工具时查看效果，修正遮挡和文字截断。然后用 `node designer.cjs propose plan.json` 提交给设计器审阅。各命令也能用 `-` 从标准输入接收同一份 JSON。

用户明确要求直接写回时，改用 `node designer.cjs apply plan.json`，随后执行 `node designer.cjs check`，报告备份位置。版本变化时重新读取并调整方案。不要直接覆盖文件来绕过冲突。未实际启动窗口时只报告静态检查结果。
