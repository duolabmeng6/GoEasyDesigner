# ElectronDesigner 桌面验收

2026 年 12 月 19 日，[提交 46f1fd3](https://github.com/duolabmeng6/GoEasyDesigner/commit/46f1fd3a28d7d2377ea302b7f2604ca96b8982e8) 的 [Electron desktop 工作流](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124) 在四个原生系统中完成构建、测试、打包、启动和[性能对照](PERFORMANCE.md)。版本为 Electron 45.8.2、Vue 3.5.48、Node.js 26.15.1、pnpm 12.30.1。

## 实测环境与下载

| 原生环境与日志 | 单元和文件测试 | 桌面操作 | 设计器和独立示例 |
| --- | --- | --- | --- |
| [macOS 26.7.3 · Apple 芯片](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155917446896) | 36 项通过 | 21 组通过 | [arm64 压缩包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/artifacts/17326239512) |
| [macOS 15.8.3 · Intel](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155919319314) | 36 项通过 | 21 组通过 | [x64 压缩包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/artifacts/17327242270) |
| [Windows Server 2025 Datacenter · 10.0.26100](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155917446616) | 36 项通过 | 21 组通过 | [x64 压缩包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/artifacts/17326389238) |
| [Ubuntu 24.04.5 LTS · Xvfb](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155917446893) | 36 项通过 | 21 组通过 | [x64 开发验证包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/artifacts/17326704151) |

GitHub Actions 下载需要登录，归档预计于 2027 年 3 月 19 日到期。解压外层文件后，用随附的 SHA-256 清单核对应用压缩包。按[使用手册](../README.zh-Hans.md)解压并启动 `ElectronDesigner` 或 `HelloWindow`。请保留整个应用目录。后续版本可在[分支工作流](https://github.com/duolabmeng6/GoEasyDesigner/actions/workflows/electron-desktop.yml?query=branch%3AElectronDesigner)中按提交查找。

四个环境均未跳过测试。Windows 已通过符号链接替换保护测试。在无权创建符号链接的 Windows 环境中，这一项会因 `EPERM` 跳过。Windows 10、11 客户端和 Windows on Arm 尚未实测。

Intel Mac [首次任务](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155917446897) 下载 Electron 失败。[重跑同一提交](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50531059124/job/155919319314) 后全部通过。两个 Mac 任务都用原生文件菜单注册的 `Cmd+S` 动作验证拖动中保存。Playwright 的合成按键会直接进入 Chromium，因而没有验证实体键盘经 macOS 到菜单的完整路径。

## 实际操作

四个任务都执行 `pnpm run check`，生成独立的 HelloWindow 项目，在生成的目录中按锁文件安装并构建。随后，`pnpm run test:packaged` 启动本机编译好的设计器与示例。

- 从空白窗口开始，拖入按钮，改文字、调整尺寸、对齐、撤销和重做。双击生成 `按钮1被单击`，输入 `await tc` 后回车，核对拼音补全写入的中文调用。
- 保存设计和手写事件，切换项目再重开。核对事件只定义一次。运行、点击、停止，验证窗口隔离、文件监视、外部改动重载和取消覆盖。
- 在设计器内打包，退出设计器，移动产物、改名源目录，再启动独立程序并触发原事件。核对成品没有设计器、模板或 `node_modules` 目录。
- 验证容器与选项卡的嵌套、图层、属性编辑、另存副本、语法错误提示及函数重绑。旅行清单覆盖全部 18 种控件，包括树形框、表格、选项卡、菜单和工具栏。
- [大项目回归](../tests/large.mjs)验证图层滚动、拼音搜索与事件定位。成组拖动 210 个控件时保存，继续移动后撤销和重做，核对磁盘与画布坐标。表格和树各 10,000 项，覆盖属性选择、滚动、折叠、末项、键盘和中文事件。
- [大项目回归](../tests/large.mjs)验证图层滚动、拼音搜索与事件定位。成组拖动 210 个控件时保存，继续移动后撤销和重做，核对磁盘与画布坐标。表格和树各 10,000 项，覆盖属性选择、滚动、折叠、末项、键盘和中文事件。
- [大项目回归](../tests/large.mjs)验证图层滚动、拼音搜索与事件定位。成组拖动 210 个控件时保存，继续移动后撤销和重做，核对磁盘与画布坐标。表格和树各 10,000 项，覆盖属性选择、滚动、折叠、末项、键盘和中文事件。
- 独立启动 HelloWindow，验证“祖国 你好”、回车发送、关闭弹窗后继续计数。

[自动测试](../tests/electron.mjs)用 Playwright 操作实际的 Electron 窗口。在持续集成中，测试程序自动返回文件选择器和消息框的结果，并核对弹窗标题、正文和按钮。磁盘读写、窗口、打包和启动均真实执行。设置 `ED_SCREENSHOTS` 可保留截图。

## Linux 录屏复核

在 Debian 13 x64 的 Xvfb 桌面上，下载上表 Ubuntu 的两个应用 ZIP，核对 SHA-256 并解压后再次执行验收。约 67 秒的录屏包含 14 个章节，通过系统鼠标和键盘输入驱动，保留了系统文件选择器和消息框。

1. 新建“初次问候”，从控件库拖一个按钮到窗口。改成“打个招呼”并居中，双击后用拼音补全写入 `await 弹窗('祖国 你好')`。
2. 保存，完全退出设计器。再次启动，从系统文件选择器打开 `design.json`，双击回到原事件，运行再停止。
3. 点击“打包”，关闭设计器。把成品移到项目目录之外并改名源目录。在文件管理器中启动成品，点击按钮后再次看到“祖国 你好”。
4. 启动解压后的 HelloWindow，确认第一次发送弹窗，关闭开关后再次发送，计数显示“已发送 2 次”。

![在 Linux 文件管理器中独立启动初次问候并点击按钮后的系统消息框](screens/independent-linux.png)

另将录屏中生成的应用压缩，解压到新目录，再次启动并核对弹窗。还在仓库外单独生成 HelloWindow，冻结安装、构建、打包并启动，验证独立项目的开发路径。复现命令见[开发规范](../CONTRIBUTING.md)。

## 交付边界

- macOS 使用本机临时签名并通过 `codesign --verify --deep --strict`。尚未使用 Developer ID 签名和公证。Windows 包尚无 Authenticode 发布者签名。下载后的 Gatekeeper 和 SmartScreen 体验仍需实测。
- 本机打包生成当前平台和架构的应用。跨系统时请复制完整项目，在目标系统的设计器中打包。Linux 用于开发验证。这个分支不提供浏览器版和旧设计文件导入。
- 仅运行、打包和分发可信项目。界面采用固定逻辑像素，运行窗口缩小时可滚动，控件不随窗口自动重排。
- 仓库另外接入的 [Cloudflare Pages](https://github.com/duolabmeng6/GoEasyDesigner/runs/155917499522) 在 `46f1fd3` 上报告网站构建失败。本次未改动网站托管设置。桌面工作流和独立应用无需网站部署。
