# ElectronDesigner 开发规范

维护时先保护这条用户路径。用户把一个按钮拖进窗口，双击编写中文事件，调整布局后保存重开，手写代码依旧能定位，打包出的程序可以在没有设计器的电脑上启动。

## 环境和日常命令

在 `ElectronDesigner` 分支的仓库根目录工作。使用 JavaScript、Vue 单文件组件和 Electron。浏览器端和业务模块用 ES 模块，Electron 主进程与沙箱预加载脚本用 `.cjs`。依赖版本由根目录和 `window/` 两份清单与锁文件确定。

```sh
npm install --global pnpm@12.30.1
pnpm install --frozen-lockfile
pnpm exec install-electron
pnpm run dev
```

`dev` 在启动前重建两个界面。修改主进程、预加载脚本或模板后重启。`start` 直接使用上一次构建结果。变更依赖时同步维护两份清单中共用的版本，执行 `pnpm --dir window install --lockfile-only` 更新模板锁文件。项目源码使用 UTF-8、LF、两空格缩进。使用 `pnpm run format` 统一格式。

## 修改放在哪里

| 目录 | 职责与约定 |
| --- | --- |
| `desktop/` | Electron 主窗口、文件对话框、项目激活、文件监视和生命周期。限制 IPC 到具体窗口及主框架。提供明确操作，避免开放任意路径写入、任意命令执行或完整 IPC 对象 |
| `src/core/` | 画布几何、名称分配、历史、事件解析和工作区状态。纯数据逻辑不要依赖 Electron，桥接能力传入工作区 |
| `src/components/` | 工具栏、控件库、图层、画布、检查器和编辑器。变更通过统一状态入口提交，保持键盘可用并提供中文无障碍名称 |
| `window/` | 能独立构建的项目模板。设计器和实际应用共用同一个控件渲染器。模板不得从设计器代码目录导入运行时模块 |
| `examples/` | 用户可以编辑的设计文件和中文事件脚本。复用正式模板，不复制另一套桌面核心 |
| `scripts/` | 构建、归档、图标和验证入口。使用固定文件清单，打包时不复制用户目录和整个仓库 |
| `tests/` | Node 单元和文件测试、真实 Electron 窗口及独立包测试。将测试项目放进隔离的临时目录 |

## 修改交互性能

- 层级查找使用 `indexDesign`。索引保存在工作区中，写入项目的仍是有序的 `controls` 数组。控件重命名、绑定变更和增删必须同步反映到拼音补全中。
- 改动设计数据后调用 `commit`。一次拖动在结束时提交一次。只有确定本次只改了一个控件，且顺序和窗口都没变时，才能传入单个控件复用其他历史记录。异步保存必须对应实际发送到主进程的版本。
- 长列表按可视范围渲染。修改侧栏、表格和树的行高时，同步更新 `RowList.vue` 或 `DataRows.vue`，保留原始下标。验证滚动到尾项、键盘操作、折叠后选择和单元格独立更新。
- 改变性能敏感路径时，用[相同脚本对照两个构建](docs/PERFORMANCE.md)，分别记录首次调用、后续调用、真实窗口操作和整段耗时。回归测试验证结果与渲染规模，避免用共享运行器上的单次耗时作为通过条件。

## 增加控件

1. 在 `window/src/model.js` 定义稳定的类型、中文名、默认尺寸、最小尺寸、属性、事件和分组。将最常用事件放在第一项。检查文档版本、数据有效性及父级限制。
2. 在 `KitNode.vue` 与 `controls.css` 中实现运行和设计共用的渲染。设计态应能选中和拖动，预览态允许交互，运行态才执行项目事件。核对键盘、禁用、隐藏、焦点、浅色和深色行为。
3. 更新控件库缩略图、检查器、图层图标、`window/api.js` 和 `src/core/events.js` 的中文属性与补全。新增源码文件时同步检查 `window/package.cjs` 的两个清单。
4. 在旅行清单或针对性的测试项目中展示控件，补充保存重开和实际交互测试，更新[格式说明](docs/FORMAT.md)。破坏已有 Electron 文档结构的变更应明确版本号和处理策略。

## 变更检查

```sh
pnpm run check
pnpm run test:e2e
pnpm run package:all
pnpm run test:packaged
pnpm run archive
```

在没有物理显示器的 Linux 开发机上，需要 GTK 3、NSS、ALSA、Xvfb、Xauth、D-Bus 和中文字体。可使用 `xvfb-run -a -s '-screen 0 1536x1016x24' dbus-run-session -- pnpm run test:packaged`。保留 Electron 的沙箱与上下文隔离。

- 编辑设计文件或 JavaScript 时验证取消、冲突和异常路径。打开项目不应执行其中的代码。保留用户的手写内容、换行和事件函数。
- 变更模板时，另用 `node scripts/demo.mjs <空闲父目录> <名称>` 生成独立项目，在生成目录冻结安装并执行 `pnpm run package`。验证它不依赖仓库的 `node_modules`。
- 需要更新图标时编辑 `assets/*.svg`，安装 Inkscape 与 ImageMagick 后执行 `pnpm run icons`。日常构建直接使用仓库中已生成的图标。
- 说明每个系统实际运行了哪些步骤、哪些调用用了自动响应、签名状态和已知问题。交叉打包应单独标注。将可执行包、录像、用户项目和机器私有配置放在源码仓库外。
- GitHub Actions 只负责本分支的构建、验证与归档。公开发布、证书签名、版本标签和合并另行决定。
