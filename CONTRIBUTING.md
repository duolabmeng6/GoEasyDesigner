# GoEasyDesigner 仓库开发规范

维护时优先保护这条路径。用户拖入一个按钮，双击写下中文事件，改动布局、保存再打开，代码仍能定位，编译出的应用可以离开设计器独立运行。

## 开始修改

从仓库根目录进入 `GoEasyDesigner/`。当前工具链是 Go 1.27.5、Wails 3.1.0、Node.js 26.15.1、pnpm 12.30.1 和 Vue 3.5.48。系统依赖见[安装说明](README.zh-Hans.md#环境安装)。

```sh
cd GoEasyDesigner
wails3 task check
wails3 task demo
cd build/HelloWindow
wails3 build
```

第一条任务执行冻结安装、前端构建、ESLint、Node 测试、Go 格式与模块检查、vet 和测试。第二条在空闲目录生成真实项目。已有同名项目会保留。若要另存，请使用设计器的新建项目菜单或 `build/bin/GoEasyDesigner --create-demo <新目录>`。

## 每类改动放在哪里

| 改动 | 入口 | 应保持的约定 |
| --- | --- | --- |
| 桌面窗口和服务 | `main.go`、`app.go` | 注册服务及生命周期。平台差异放进对应包，错误传给调用方 |
| 项目与外部进程 | `internal/project/`、`Terminal/`、`mymodel/` | 先识别项目，再选择固定操作。每个命令只能结束一次，退出时关闭进程和文件监视 |
| 桌面与浏览器 | `frontend/src/desktop.js`、`action/app.js` | 在桥接层集中处理 Wails 调用和事件解包。浏览器用文件导入导出，禁止静默模拟桌面成功 |
| 编辑器与状态 | `frontend/src/core/`、`stores/`、`components/designer/` | 纯转换、状态、界面分离。核心模块不依赖 DOM、Pinia、Wails 或网络 |
| 组件 | `frontend/src/components/boxs/<库>/<名称>/` | 同名 JS 定义默认值，同名 Vue 负责渲染，`名称Attr.vue` 负责设计器属性面板 |
| 独立应用 | `template.go`、`TemplateProject/window/`、`TemplateProject/hello/` | 示例复用正式模板。运行时控件不依赖设计器状态，生成项目不携带属性面板或工作区路径 |

## 文件和事件

- `design.json` 保存可编辑的组件树。根窗口在数组首项，子节点在 `childComponents`。保留未知字段、组件 ID、层级、`componentName` 和 `event_*`。读取老文件时避免无条件改写。
- `__aux_code.js` 是可再生成的索引。`comps.Win` 指向窗口，`comps.问好按钮` 指向同名控件。命名冲突必须提示，避免覆盖已有映射。示例索引由测试对照生成器。
- `event.js` 属于用户。只在明确添加事件时修改，在 `BindWindowEvent` 内的唯一插入标记前追加。已有处理函数只定位。语法错误、标记缺失或外部编辑冲突时保留用户内容。
- 例如 `event_click` 保存 `问好按钮被单击`，处理函数定义在 `c.问好按钮被单击`。显示语言变化不能重命名已有绑定。运行项目和加载自定义组件会执行代码，只使用可信来源。

## 代码与依赖

- UTF-8、LF，缩进见根目录 `.editorconfig`。Go 交给 gofmt。前端使用 ES 模块，Vue 新组件用 `<script setup>`，避免隐式全局变量。中文领域名称和公开绑定保持一致。新增通用 JS 函数用 lowerCamelCase，组件用 PascalCase，Go 按导出语义命名。
- 关注行为变更，避免同时重排无关文件。不要吞掉异常、屏蔽全部 Vue 警告、记录用户源码或硬编码个人路径。事件监听、文件监视、定时器和编辑器在卸载时释放。
- 新控件从 `el/Button` 入手。同步默认值、属性、翻译、渲染和事件列表。确认双击生成默认事件，保存重开后可用，独立窗口里的事件也真正触发。
- 直接依赖锁定明确版本。升级共享库时同时更新设计器与模板的依赖清单及两份 pnpm 锁文件。更新 Wails 时同时检查 CLI、Go 模块、前端运行库、示例和 CI。不要提交 `node_modules`、`dist`、生成的项目、二进制产物或凭据。
- 改动设计格式时附带旧样本和往返测试。新增行为先写最小复现，再修复。修改绑定需同步 Go 方法、前端调用、帮助和相关测试。

## 合并和发布

一次改动围绕一个可验证的用户行为。提交说明写明变更和理由，合并说明记录命令、结果、未测平台和回退办法。触及保存、事件、模板、进程或跨端能力时，按[验收清单](GoEasyDesigner/VERIFICATION.md)跑浏览器和桌面流程。区分平台实测、交叉编译、未验证。

现有发布工作流会检测提交消息中的 `发布` 字样。普通提交避免该触发词。正式发版前核对版本、发布说明、三端产物及实机结果。未经过签名、公证或平台启动的包明确标记为测试包。
