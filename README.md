# ElectronDesigner

**拖入控件，双击写中文事件。也可以把界面和事件一起交给 Codex 或 Claude Code，审阅后打包成独立桌面应用。**

这是 GoEasyDesigner 的 `ElectronDesigner` 分支。设计器、控件、模板和示例统一使用 Electron 45.8.2、Vue 3.5.48 和 JavaScript。桌面交付面向 macOS 与 Windows，Linux 用于开发验证。这个分支使用新的 `design.json` 格式，旧版设计文件请在 [main 分支](https://github.com/duolabmeng6/GoEasyDesigner/tree/main) 中打开。

[下载已验证的桌面包](docs/VERIFICATION.md#实测环境与下载) · [使用手册](README.zh-Hans.md) · [AI 协作与项目技能](docs/AI.md) · [项目格式与中文 API](docs/FORMAT.md) · [开发规范](CONTRIBUTING.md) · [验收记录](docs/VERIFICATION.md) · [性能实测与复现](docs/PERFORMANCE.md)

![浅色外观下的问候卡片设计界面](docs/screens/studio-light.png)

## 从第一个按钮开始

1. 启动 ElectronDesigner。点击工具栏的“新建项目”，选择“空白窗口”，填写名称并创建。
2. 把左侧的“按钮”拖进画布，在右侧把文本改成“点我问好”。
3. 双击画布上的按钮。光标将落在 `event.js` 的 `按钮1被单击` 函数里。输入 `await tc`，从补全列表里选择“弹窗”。

```js
export async function 按钮1被单击(事件) {
  await 弹窗('祖国 你好')
}
```

4. 保存，打开其他项目，再选择原项目目录中的 `design.json`。再次双击按钮会定位到已有函数。
5. 点击“运行”，在项目窗口里点击按钮。确认弹窗内容后，回到设计器点击“停止”。
6. 点击“打包”，从运行日志选择“显示打包结果”。把整个输出目录移到项目外，退出设计器，再独立启动。macOS 可以直接复制其中的 `.app`。

使用预先打包的设计器新建、运行和打包项目，无需另装 Node.js、包管理器或编译器。同一项目可以带到另一台装有设计器的电脑，在目标系统上重新打包。

## 从一句需求开始

点“AI 协作”或按 ⌘K / Ctrl+K。第一次打开的问候卡片可以离线试“换上星夜主题”。展开左边的“清零按钮”，看它放在哪里，再切到“事件代码”，检查清零函数。“采用方案”把界面和事件放在同一个撤销步骤里。保存后，仍可继续拖动控件、双击改代码。

![审阅星夜方案的界面、控件变更和事件](docs/screens/night-example.png)

- **直接生成**。装好并登录 Codex CLI 或 Claude Code。右键选中按钮，点“用 AI 调整选区”，说明行为并发送。工具会收到需求、完整设计和事件源码。请先移除敏感内容。
- **项目技能**。点击“保存并复制任务”。在项目文件夹启动 Codex 或 Claude Code，把任务粘贴到助手的对话框。技能会用项目里的离线工具检查布局与事件，提交方案供设计器审阅。技能命令需要 Node.js 24 或更高版本。
- **从仓库新建应用**。本分支也提供同名技能。在 Codex 中用 `$electron-designer`，在 Claude Code 中用 `/electron-designer`，后接新项目的位置和需求。

完整流程、冲突处理和使用限制见[协作指南](docs/AI.md)。设计器无需登录即可使用可视化编辑、本地示例和打包功能。

## 从空白窗口到一页账本

[一页账本](docs/LEDGER.md)从一个没有控件的窗口开始。Codex 通过项目技能设计了 54 个控件、26 处事件绑定、中文事件代码和图标。试用时发现未保存的金额会随窗口关闭丢失，第二轮方案补上了草稿保护。现在可以在“新建项目”里选择“一页账本”，双击“保存账目”查看完整代码。

![独立启动的一页账本，显示三笔收支与结余](docs/screens/ledger.png)

## 可编辑的示例

| 新建模板 | 可以试什么 |
| --- | --- |
| 问候卡片 | 修改问候语，点击“发送问候”或在输入框按回车。每触发一次就更新计数。关闭“显示弹窗”之后仍会计数 |
| [一页账本](docs/LEDGER.md) | 记收支、改金额、按月查账，导出筛选结果。试运行与独立应用分别存档，打包不会携带账目 |
| 旅行清单 | 选择城市，筛选行程，编辑表格对应的详情。用工具栏新增、菜单复制或移除行程，再到偏好页切换出行方式。示例展示全部 18 种控件，编辑内容只保留在当次运行中 |

![独立运行的旅行清单](docs/screens/gallery.png)

## 从源码开发

从本分支的仓库根目录执行。开发机使用 Node.js 24 或更高版本，仓库验证使用 26.15.1 和 pnpm 12.30.1。

```sh
npm install --global pnpm@12.30.1
pnpm install --frozen-lockfile
pnpm exec install-electron
pnpm run dev
```

| 命令 | 结果 |
| --- | --- |
| `pnpm run check` | 检查格式、ESLint、项目、事件和协作测试，构建设计器、控件和离线工具 |
| `pnpm run test:e2e` | 用实际 Electron 窗口测试开发构建，需要图形桌面 |
| `pnpm run bench --rounds 5` | 构建当前版，在隔离目录测量小、中、大项目和万行数据窗口 |
| `pnpm run bench:compare --baseline ../ed-before` | 顺序执行两个已构建版本，输出原始样本和离线[性能报告](docs/PERFORMANCE.md) |
| `pnpm run demo` | 将可编辑的独立问候项目生成到 `out/HelloWindow`，同名目录已存在时退出并保留内容 |
| `pnpm run ledger` | 在 `out/一页账本` 生成可编辑项目，包含控件源码、项目技能和锁文件 |
| `pnpm run package:ledger` | 在 `release/` 打包本机独立版一页账本 |
| `pnpm run package:all` | 在 `release/` 中打包当前系统的设计器和独立示例 |
| `pnpm run test:packaged` | 启动整包并测试新建、保存重开、运行停止、离线打包与独立启动 |
| `pnpm run archive` | 将设计器、HelloWindow 和一页账本归档到 `release/archives/`，写出 SHA-256 清单 |
| `pnpm run test:archives` | 校验这三个 ZIP，在临时目录中解压并运行完整桌面测试 |

提交到本分支时，工作流会在不同系统上构建和测试。可从 [Electron desktop](https://github.com/duolabmeng6/GoEasyDesigner/actions/workflows/electron-desktop.yml?query=branch%3AElectronDesigner) 查看各次运行及其归档。开发构建没有 Developer ID 公证或 Windows 发布者签名。请先阅读[平台验证说明](docs/VERIFICATION.md)。

## 分发与安全

仅运行来源可信的项目。事件代码是 JavaScript，运行时拥有应用内的中文窗口接口。设计器读取项目时只解析设计数据和代码文本。桌面主进程通过受限通道提供文件、窗口和打包能力。生成项目保留自己的 Electron 入口、Vue 源码和依赖锁文件，可离开本仓库继续开发。

设计器和控件模板遵循 [LGPL v3](LICENSE)。构建目录的 `THIRD_PARTY.md` 由实际打入包中的依赖生成。发布前请保留许可证和相应源码，并完成目标系统要求的签名与分发检查。
