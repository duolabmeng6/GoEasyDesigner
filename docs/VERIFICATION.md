# ElectronDesigner 桌面验收

2026 年 12 月 20 日，在 [Electron desktop 工作流](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985)中验证了[桌面代码 e1aea2d](https://github.com/duolabmeng6/GoEasyDesigner/commit/e1aea2ddda32c3069234eebe0d8da455b0d02688)。四个环境分别生成、启动并测试了本机的设计器和 HelloWindow。工具链使用 Electron 45.8.2、Vue 3.5.48、Node.js 26.15.1 和 pnpm 12.30.1。

## 实测环境与下载

| 环境与完整日志 | 单元和文件测试 | 打包版桌面操作 | 设计器和示例 | 界面 |
| --- | --- | --- | --- | --- |
| [macOS 26.7.3 · Apple 芯片](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/job/156032868219) | 65 项通过 | 32 组通过 | [arm64 包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17342296729) | [截图](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17342172778) |
| [macOS 15.8.3 · Intel](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/job/156032868031) | 65 项通过 | 32 组通过 | [x64 包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17341997118) | [截图](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17342252463) |
| [Windows Server 2025 · 10.0.26100](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/job/156032868266) | 65 项通过 | 32 组通过 | [x64 包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17341538361) | [截图](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17342212206) |
| [Ubuntu 24.04.5 · Xvfb](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/job/156032868485) | 65 项通过 | 32 组通过 | [x64 开发验证包](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17341813956) | [截图](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50567911985/artifacts/17342266628) |

GitHub Actions 的下载需登录，归档预计在 2027-03-20 到期。解开外层归档后，用随附的 SHA-256 清单核对两个应用 ZIP。运行时请保留完整目录。四个平台的八个压缩包另行下载并检查了 SHA-256、ZIP 完整性、模板和成品内容。各平台原始性能样本见[性能实测](PERFORMANCE.md)。

[第二次四平台验收](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50569394603)基于 [4e514bb](https://github.com/duolabmeng6/GoEasyDesigner/commit/4e514bba12ab46447ade2c1373b24da359a25ed3)。只改动了测试中用于查看离线 HTML 的临时窗口。四个环境再次各通过 65 项测试和 32 组打包版操作，均无跳过。上表保留与性能数据及录屏对应的应用构建。

## 验收覆盖

- **从画布到独立启动**。新建中文目录，拖入按钮，改文字和大小，双击生成中文事件。用 `await tc` 补全弹窗调用，保存后切换项目再打开，核对函数只出现一次。运行、点击、停止、打包，退出设计器，移走成品并改名源目录，再启动成品并触发同一个事件。
- **输入与编辑**。搜索事件按回车不会写入多余的换行，也不会为未绑定的控件创建函数。注入带有 `isComposing` 或键码 229 的按键，核对属性框焦点和发送次数。覆盖重命名同步、补全、语法错误、绑定缺失、文件监视和另存副本。
- **控件与大项目**。旅行清单覆盖 18 种控件。验证 240 个控件的审阅分页、拼音定位、原尺寸和全貌切换。拖动 210 个控件时保存并检查撤销。树和表格各 10,000 项，检查滚动、选中、折叠、键盘和事件。详见[大项目流程](../tests/large.mjs)。
- **AI 与手工编辑并行**。验证草稿、选区、继续调整、隐藏控件定位、取消生成、剪贴板写入失败、过期保护、收到项目方案、界面和代码一起撤销。外部修改按控件属性和代码段选择来源。检查合并前再次变化、无效组合回退和关闭时子进程清理。详见[协作流程](../tests/assistant.mjs)。
- **交付隔离**。用项目锁文件构建独立项目。打包应用带有运行所需的代码和资源，排除了设计器、项目技能、待审方案、助手备份和开发依赖。

[跨平台桌面测试](../tests/electron.mjs)由 Playwright 操作 Electron 窗口。文件选择器和消息框按预设结果应答并核对参数。CI 中的命令行客户端由隔离测试进程代替。磁盘读写、应用进程、窗口和打包均实际执行。

## Linux 补充实测

在 Debian 13 x64 的 Xvfb 桌面解压 Ubuntu 的归档，重新运行全部桌面流程。两段录屏使用打包版、系统窗口管理器和鼠标键盘输入。

1. 在“初次问候”里拖入按钮、对齐和双击写事件。退出再启动，从系统文件选择器打开项目，运行和停止。移出打包结果，改名源目录，从文件管理器独立启动并看到“祖国 你好”。
2. 在“星夜问候”中，把带版本的需求交给 Codex 项目技能。审阅界面和事件、撤销再重做、保存。按拼音定位清零函数，核对源码没有变化。运行、停止、打包、移出程序和源目录，独立验证问候、计数和清零。

解压后另行打开了初次问候、HelloWindow、星夜问候、星夜问候待审阅版、旅行清单和空白窗口。逐个核对项目技能与静态检查结果，确认待审阅版可以查看并丢弃方案。分别解压两段录屏生成的独立程序，实测中文弹窗、计数和清零。离线 HTML 中的按钮可以点击，但不会执行项目事件。

![独立启动初次问候时的 Linux 系统弹窗](screens/independent-linux.png)

### 官方客户端和模型的测试边界

- 在禁用外部网络的 Linux 隔离环境中，分别运行 Codex CLI 0.172.0-alpha.2 和 Claude Code 2.1.353。回环地址上的测试服务返回预置内容。测试进程使用临时目录和测试密钥。
- 两个客户端都加载了生成项目中的技能，执行 `inspect`、`preview`、`render` 和 `propose`。核对八处界面变动和清零事件，提交方案后两个原文件均未变动。另测了授权写入命令 `apply`，核对备份与原件逐字一致。
- 从解压后的设计器分别选择两款工具并发送。核对按钮选区、需求和版本，检查返回的中文事件，确认采用前后磁盘都保持原样。保存后运行、点击、核对“祖国 你好”并停止。直接生成请求没有向模拟服务声明可用工具。
- 未使用真实账户、计费额度或云端模型。没有验证开放式自然语言需求的生成质量、实际认证、限流或联网时延。仅在 Linux 上跑了这两款官方客户端。

## 已处理的问题和验证范围

- [较早的 Intel Mac 任务](https://github.com/duolabmeng6/GoEasyDesigner/actions/runs/50566779183/job/156029369051)出现项目方案提醒超时。现保留系统目录事件，另用每 1.5 秒的文件元数据检查补足遗漏。在模拟目录事件完全丢失时验证了方案新增、移除、外部改动和自身保存。
- 在 Linux 复测时，用于检查离线 HTML 的隐藏测试窗口出现过一次 15 秒截图超时。交替各试十次，在三秒截图限时下隐藏窗口超时三次，可见窗口全部完成。测试现在[等待窗口显示](../tests/assistant.mjs)后才操作。
- macOS 使用本机临时签名，未做 Developer ID 签名、公证或下载后的 Gatekeeper 验证。Windows 测试机是 Server 2025。Windows 10、11、ARM64、Authenticode 签名与 SmartScreen 尚未验证。Mac 拖动中保存通过调用原生菜单动作验证。真实键盘快捷键和各系统的中文输入法候选界面仍需人工验证。
- Linux 仅用于开发验证。应用按当前系统和架构打包。该分支使用独立项目格式，未提供旧设计文件导入或浏览器版。窗口为固定坐标布局，变小后可滚动。
- 该提交附带的 [Cloudflare Pages 检查](https://github.com/duolabmeng6/GoEasyDesigner/runs/156032896442)和 Vercel 网站部署报告失败。桌面构建独立完成，本次没有修改网站托管设置。
