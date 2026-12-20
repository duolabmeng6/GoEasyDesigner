# Electron 窗口项目

用 ElectronDesigner 打开本目录的 `design.json`。项目的主程序、界面源文件和事件代码均在本目录，运行无需设计器进程。

- `design.json` 保存窗口、控件、坐标和事件名。`event.js` 保存手写的 JavaScript，以具名函数导出事件。双击控件可定位到函数。
- 在事件内用 `await 弹窗('祖国 你好')` 弹出系统提示。`组件.标签1.文本 = '完成'` 可更新名为标签1的控件。`事件.值` 提供输入内容或选中项。控件名以设计器中填写的名称为准。
- `api.js` 提供中文接口，`main.cjs`、`host.cjs` 和 `preload.cjs` 负责桌面窗口和受限通信。`src/` 是 Vue 3 控件源码。`dist/` 为已构建的界面。

## 需要保存运行数据时

窗口载入时先调用 `await 窗口.读取数据()`。首次使用会返回 `null`。等待 `await 窗口.保存数据(对象)` 成功后再显示保存成功。编辑期间把 `窗口.有未保存内容` 设为 `true`，保存或放弃后设回 `false`，避免误关。导出表格用 `await 窗口.导出表格(含表头的二维数组, '明细')`。

运行数据以明文保存在系统用户目录，项目文件和成品包均不携带存档。试运行与独立包使用各自的存档。更新成品请保留产品名和 `package.json` 里的 `dataId`。新项目在设计器里创建或另存时会分配新标识。

## 交给 Codex 或 Claude Code

在项目目录启动已安装并登录的工具。在 Codex 中用 `$electron-designer`，在 Claude Code 中用 `/electron-designer`，后接需求。可以试试“添加清空按钮，清空输入后将计数归零”。在设计器中查看生成的方案，采用后保存并运行。项目带有[检查和生成方案的工具](ASSISTANT.md)，执行 `node designer.cjs check` 无需安装依赖。

## 在设计器之外开发

使用 Node.js 24 以上和 pnpm 12.30.1。首次安装需要联网。

```sh
pnpm install --frozen-lockfile
pnpm start
pnpm run dev
pnpm run package
```

`start` 使用现有界面资源，`dev` 重建控件后启动。`package` 在 `out/` 创建当前系统和架构的独立应用。保留整个输出目录，macOS 可复制其中的 .app。分发前另行完成签名和公证。

设计器打包仅收集模板声明的运行文件。若手工添加模块或资源，请同步修改 `package.cjs` 中的文件清单并使用本项目内的打包命令。只运行可信来源的项目。
