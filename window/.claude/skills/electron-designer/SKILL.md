---
name: electron-designer
description: 编辑 ElectronDesigner 窗口项目的 design.json 和 event.js。用户要求设计界面、调整控件、写中文事件、修复绑定或接手这个项目时使用。
---

在包含 `designer.cjs` 的项目根目录工作。阅读 `ASSISTANT.md`，运行 `node designer.cjs inspect`，再读取 `design.json` 与 `event.js`。只使用 `node designer.cjs catalog` 中的控件和项目 `api.js` 中的接口。

把用户需求做成一份同时包含界面和事件的方案。保留现有逻辑，逐项核对控件名、父容器和事件导出。先用 `node designer.cjs preview` 校验，再用 `node designer.cjs propose` 提交给设计器审阅。两条命令均可从标准输入接收同一份 JSON。

用户明确要求直接写回时，改用 `node designer.cjs apply`，随后执行 `node designer.cjs check`，报告备份位置。版本变化时重新读取并调整方案。不要直接覆盖文件来绕过冲突。未实际启动窗口时只报告静态检查结果。
