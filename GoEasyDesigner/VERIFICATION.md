# GoEasyDesigner 迁移验收

本次使用 Go 1.27.5、Wails CLI 与运行库 3.1.0、Vue 3.5.48、Node.js 26.15.1 和 pnpm 12.30.1。测试环境为 Debian 13 x86-64、GTK 3.24、WebKitGTK 4.1、Xvfb 和 D-Bus。Linux 桌面设计器使用 CGO 构建。容器中的项目编译使用 Wails 的可选 PureGo 后端，另用默认 CGO 构建并启动同一示例。

## 平台结果

| 范围 | 已实测 | 限制 |
| --- | --- | --- |
| Linux x86-64 | 新建窗口项目、拖拽、属性、双击生成事件、编辑中文、保存、原生文件对话框重开、运行、停止、编译、独立启动、重复点击弹窗 | 仅覆盖 X11 和 GTK 3，未测 Wayland 或 GTK 4 |
| Chromium | 拖拽和点击添加、编辑代码、导出三个文件、新建、同时导入设计及事件、双击恢复代码 | 浏览器无原生文件监视和本地编译能力，未测 Safari、Firefox |
| Windows x64 | 从 Linux 交叉编译设计器 GUI 及示例程序，检查 PE 格式 | 未在 Windows 启动，未验收 WebView2、对话框、停止进程和安装部署 |
| macOS | 交叉编译设计器和示例的 arm64、amd64 版本，检查 Mach-O 格式 | 未在 macOS 启动，未在本机打包、签名、公证或验证 DMG |
| Electron | 验证 npm 命令选择逻辑 | 未启动实际 Electron 应用 |

## 桌面手工复现

1. 在设计器中新建内置 Wails 3 窗口项目，拖入一个按钮，设为主要按钮，将文字改为“点我”。
2. 双击按钮。在 `event.js` 自动生成的处理函数中加入 `await Dialogs.Info({Title: '提示', Message: '祖国 你好'})`，按 Ctrl+S 或 ⌘S。检查 `design.json` 中的 `event_click` 引用同名函数。
3. 新建空白设计，再用系统文件对话框打开项目的 `frontend/src/win/design.json`。检查按钮和代码都在。
4. 点击运行，检查项目窗口及弹窗。关闭弹窗后点击停止，确认项目窗口关闭，命令结束，运行按钮恢复。用其他编辑器替换 `event.js`，检查设计器在没有未保存更改时自动重载。
5. 点击编译，关闭设计器。将项目生成的 `build/bin/Window` 单独复制到空目录后启动。点击“点我”，确认原生消息框显示“祖国 你好”，关闭并再次点击。Windows 对应文件为 `Window.exe`。

修复了 WebKitGTK 拖拽时未设置数据导致按钮丢失的问题。停止开发进程时，Linux 和 macOS 会先发终止信号，让 Wails 结束它创建的子进程组。Linux 已实际检查窗口及活跃进程。Windows 使用 taskkill 结束进程树。

## 自动验证

从含 `go.mod` 的目录执行 `wails3 task check`。需分步检查时，先生成前端构建输出供 Go 嵌入。

```sh
pnpm --dir frontend install --frozen-lockfile
pnpm --dir frontend run check
pnpm --dir frontend run build
go mod verify
go vet -tags gtk3 ./...
go test -race -tags gtk3 -count=1 ./...
```

浏览器回归需要 Python、Playwright 和 Chromium。在一个终端启动 Vite。

```sh
pnpm --dir frontend run dev --host 127.0.0.1 --port 5173 --strictPort
```

在另一个终端执行以下命令。Linux 原生回归还需要 `wails3`、`xdotool`、`xvfb`、`xauth`、`dbus-run-session`、中文字体及 GTK/WebKitGTK。只运行浏览器测试时可省略环境变量和最后一条命令。

```sh
export GED_BUTTON_EXPORT="$(mktemp -d)"
python tests/browser.py
WEBKIT_DISABLE_DMABUF_RENDERER=1 xvfb-run -a dbus-run-session -- \
  go test -tags gtk3 -timeout 12m -run '^TestCompiledButton$' -count=1 -v .
```

浏览器测试断言保存的点击绑定和处理函数中的中文消息。Linux 测试将这些文件写入全新模板、编译、移动程序并启动，按保存的位置点击，检查同一进程打开标题为“提示”的对话框。弹窗正文另由实际桌面截图核对。自动测试在有窗口管理器和仅使用 Xvfb 两种环境中均通过。仅在设置 `GED_BUTTON_EXPORT` 时运行这项集成测试。

## 本轮变更和复测

- 未在 PATH 中提供旧版命令。内置窗口和 HelloWindow 示例只使用 Wails 3。无有效 Wails 3 依赖的 Go 项目不能运行、编译或作为 Go 模板导入。单独的设计数据仍可打开，JS 与 Go 绑定需要手动迁移。
- 在 Linux 运行内置 HelloWindow，连续点击两次。计数、Go 服务时间和“祖国 你好”消息框均符合预期。示例与设计器使用相同的控件、Vue 版本和运行库。
- 使用 `wails3 task check` 检查两份依赖清单、模板映射、前端代码和 Go 代码。另通过了 `go test -race -tags gtk3 -count=1 ./...`。本轮在 Linux 重现并修复了 WebKitGTK 下 Monaco 粘贴空文本的问题。
- 在 Xvfb 中 GTK 文件对话框关闭时偶有控件事件警告，未阻断本轮流程。云端后台环境未启用无障碍总线。

## 待验证项

- 尚未覆盖每一种控件、第三方自定义组件、所有历史文件格式、真实外部 IDE、远程模板下载及在线更新。IDE 跳转只做本地 HTTP 和参数测试。更新集成测试涉及网络和系统交互，默认跳过。
- 工作流经过 actionlint 静态检查。未触发远程 CI、Pages 部署或发布。Vite 仍有大文件提示，首次编译需安装依赖。
