<p align="center" style="text-align: center">
<img src="GoEasyDesigner/build/appicon.png" width=256  height=256 />
</p>

<p align="center">
</p>

<div align="center">
<strong>
<samp>

[English](README.md) · [简体中文](README.zh-Hans.md)

</samp>
</strong>
</div>

# 窗口设计师
![666](https://github.com/duolabmeng6/GoEasyDesigner/assets/59047063/a89d2ab9-9ba3-4efc-b0fa-0a7dcc3bcfc1)


这是一个简单易用的可视化界面设计工具，基于Go语言开发，使用Wails框架，支持Windows、MacOS、Linux等系统。

主仓库 https://github.com/duolabmeng6/GoEasyDesigner 

镜像仓库 https://gitee.com/duolabmeng666/go-easy-designer 

**项目进度：**

项目处于积极开发阶段 欢迎前端大佬pr

已完成任务：

- [x] 跨平台兼容性：支持Windows、MacOS和Linux系统。

- [x] 界面设计和功能开发：完成整体界面布局、功能流程设计、界面绘制、属性修改、组件拖拽、双击组件跳转到对应事件函数等核心功能的开发。

- [x] 智能代码编辑器：实现了代码编辑框的汉字首字母输入提醒功能，提高了编码效率。

- [x] [goefun库](https://pkg.go.dev/github.com/duolabmeng6/goefun#section-sourcefiles) 库中文函数库支持：在Golang中使用中文函数进行开发。

- [x] 组件库：已完成按钮、编辑框、标签、开关、单选框、多选框、常用布局、弹性布局、树形框、菜单、表格、进度条、选择夹、常用布局弹、性布局等组件的开发。

- [x] 自定义组件支持：允许创建自定义组件，例如登录框等模板，以便快速应用开发。

- [x] 集成开发环境：提供了一键配置环境压缩包，简化开发环境的搭建。

- [x] 多语言支持：应用支持中文和英文等多种语言。

- [x] jsefun库支持：已开发 https://www.npmjs.com/package/jsefun

- [x] 支持ElectronJS：将支持ElectronJS作为后端技术。 [Electron 启动模板](https://github.com/duolabmeng6/electron-template-easy-desinger)

待完成任务：

- [ ] 组件库完善：正在进行中， [element-plus](https://element-plus.org/zh-CN/component/button.html) 组件的进一步完善。
- [ ] 自定义云组件 用户可以自己上传模板供其他用户使用

# 在线体验

感谢朋友提供的服务器,可以愉快的在线体验了

国外地址: https://go-easy-designer.vercel.app

浏览器保存时会下载 `design.json` 和 `__aux_code.js`，有事件代码时还会下载 `event.js`。请允许多文件下载。重新打开时同时选择设计与事件文件。将导出的文件放进相应项目的 `frontend/src/win` 目录后可用桌面端编译。覆盖已有事件代码前请先备份。

[视频教程10分钟了入门](https://www.bilibili.com/video/BV1ou4y1r7WS)

[视频教程3分钟学会自定义组件封装](https://www.bilibili.com/video/BV1ar4y1f7Rq)

# 环境安装

设计器和新建的窗口项目使用 Go 1.27.5、Wails 3.1.0 和 Vue 3.5.48。开发或编译需要 Node.js 26.15.1 和 pnpm 12.30.1。运行编译后的窗口程序只需要对应平台的运行库。

- Linux 使用 GTK 3 和 WebKitGTK 4.1。Debian 或 Ubuntu 可安装 `build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev`。中文界面需有中文字体。
- Windows 需要 Microsoft Edge WebView2 Runtime。
- macOS 开发需要 Xcode Command Line Tools。

```sh
npm install -g pnpm@12.30.1
go install -tags gtk3 github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 version
```

把 Go 的可执行文件目录加入 PATH。从仓库根目录执行以下命令可构建并启动设计器。

```sh
cd GoEasyDesigner
wails3 build
wails3 task run
```

# 项目创建

1. 在桌面端选择“新建项目”，使用“内置窗口项目 (Wails 3)”。选择空闲的项目路径。模板已内置，首次编译仍需下载 Go 和前端依赖。
2. 把按钮拖到窗口，修改文字为“点我”，双击按钮进入生成的事件函数。在函数内加入下方代码。
3. 使用 Ctrl+S 或 ⌘S 保存。通过“打开”选择项目的 `frontend/src/win/design.json`，双击按钮检查代码。
4. 点击“运行”验证效果，点击“停止”结束进程。点击“编译”后，可单独打开项目的 `build/bin/Window`，Windows 下为 `Window.exe`。

```js
await Dialogs.Info({Title: '提示', Message: '祖国 你好'})
```

新模板的 `event.js` 已从 `@wailsio/runtime` 导入 Dialogs。保留事件插入标记，`__aux_code.js` 会在保存时重新生成。可在项目根目录运行 `wails3 dev` 和 `wails3 build`。预览只显示界面，原生事件需要运行项目。

## 运行内置示例

新建项目时选择“你好，窗口示例 (Wails 3)”，也可以在含 `go.mod` 的目录执行 `wails3 task demo`。打开生成的 `build/HelloWindow/frontend/src/win/design.json`，双击“点我”查看中文事件。运行后点击按钮，界面会显示点击次数和 Go 服务返回的时间，并弹出“祖国 你好”。

设计器只运行和编译 Wails 3 窗口项目及带根目录 npm 脚本的 Electron 项目。原有设计文件仍可打开。迁移时请在新模板中复用 `design.json`，逐项迁移手写的 Go 和 JS 代码。设计器不会自动转换旧绑定。只运行可信项目。

参见[仓库开发规范](CONTRIBUTING.md)和[实测结果](GoEasyDesigner/VERIFICATION.md)。

# 使用说明

### 下载 GoEasyDesigner

[Wails 版下载](https://github.com/duolabmeng6/GoEasyDesigner/releases/latest) · [Node.js / Electron 版下载](https://github.com/duolabmeng6/GoEasyDesigner/releases/tag/electron-v1.0.0) · [ElectronDesigner 源码](https://github.com/duolabmeng6/GoEasyDesigner/tree/ElectronDesigner)

Wails 版使用本分支的项目格式。Electron 版采用独立的设计文件和事件接口，包含可视化编辑、AI 项目技能和一页账本示例。请按项目类型下载。

界面设计文件在这里

```
build/HelloWindow/frontend/src/win/design.json
```

### webstorm IDE代码跳转插件

想体验双击组件在ide中自动跳转到对应函数 请在webstorm中安装 QtEasyDesigner 插件,在本项目的文件中，

安装后在IDE编辑器中右键看到 `配置 QtEasyDesigner ` 

macos填写路径
```
/Applications/GoEasyDesigner.app/Contents/MacOS/GoEasyDesigner
```

window填写exe的路径
```
C:\GoEasyDesigner\GoEasyDesigner.exe
```

后续使用的话 打开 `design.json` 在编辑器中右键  `打开 QtEasyDesigner ` 界面就出来了

js代码使用 webstorm ide 绝大部分编写代码都应该在 js中编写,如果js无法实现的再调用go代码
go代码使用 goland IDE 编写 一般情况下代码写在 app.go 中

### 开发设计器

进入仓库下的 `GoEasyDesigner` 目录。运行 `wails3 dev` 监视源文件，或运行 `pnpm --dir frontend run dev` 调试浏览器界面。直接执行 Go 测试前请先构建前端。IDE 插件可用 `文件路径=/path/to/design.json port=8080` 启动设计器。内置编辑器默认启用，外部 IDE 可在项目配置中选择。

[构建说明](GoEasyDesigner/build/README.md) · [测试与平台验证](GoEasyDesigner/VERIFICATION.md)

# 窗口设计师开发案例

[多多投屏](https://gitee.com/duolabmeng666/projection_screen_tv) 轻轻松松在MacOS和Window中将视频文件投屏到电视上,跟手机的投屏功能一致,无需nas等繁琐操作.直接文件投屏.

# 贡献

贡献者列表对于自述文件来说太大了！ 所有为这个项目做出贡献的杰出人士在这里 [贡献列表](https://github.com/duolabmeng6/GoEasyDesigner/graphs/contributors)
后面我们会制作页面


# 许可证

本项目采用 [GNU Lesser General Public License (LGPL) 版本 3](LICENSE) 进行许可。详细信息请参阅许可证文件。

# 学习交流

QQ群: 927427009

# 赞赏

如果这个项目对你有帮助，可以请作者喝杯咖啡

![](README.assets/swskm.jpg)
