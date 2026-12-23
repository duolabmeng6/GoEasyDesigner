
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

# Window Designer
![666](https://github.com/duolabmeng6/GoEasyDesigner/assets/59047063/a89d2ab9-9ba3-4efc-b0fa-0a7dcc3bcfc1)

This is a simple and easy-to-use visual interface design tool, developed in Go language using the Wails framework, supporting systems like Windows, MacOS, Linux, etc.

Main Repository: https://github.com/duolabmeng6/GoEasyDesigner

Mirror Repository: https://gitee.com/duolabmeng666/go-easy-designer

**Project Progress:**

The project is in active development. Front-end experts are welcome to contribute PRs.

Completed tasks:

- [x] Cross-platform compatibility: Supports Windows, MacOS, and Linux systems.
- [x] Interface design and functionality development: Completed overall layout design, functional process design, interface drawing, property modification, component dragging, double-clicking components to jump to corresponding event functions, and other core features.
- [x] Intelligent code editor: Implemented the Chinese character initial letter input reminder function for the code editing box, enhancing coding efficiency.
- [x] [goefun library](https://pkg.go.dev/github.com/duolabmeng6/goefun#section-sourcefiles) Chinese function library support: Developing using Chinese functions in Golang.
- [x] Component library: Completed development of components like buttons, text boxes, labels, switches, radio buttons, checkboxes, common layouts, flex layouts, tree boxes, menus, tables, progress bars, file selectors, and more.
- [x] Custom component support: Allows the creation of custom components, such as login boxes, for rapid application development.
- [x] Integrated development environment: Provided a one-click environment setup package, simplifying the construction of the development environment.
- [x] Multilingual support: The application supports multiple languages including Chinese and English.

Tasks to be completed:

- [ ] jsefun library support: Planned and awaiting development.
- [ ] Component library enhancement: Ongoing, further improvement of [element-plus](https://element-plus.org/zh-CN/component/button.html) components.
- [ ] Support for ElectronJS: Planned, will support ElectronJS as backend technology.
- [ ] Custom cloud components: Users will be able to upload their templates for others to use.

# Online Experience

Thanks to a friend's server, you can now enjoy an online experience.

International address: https://go-easy-designer.vercel.app

Enable multiple downloads. The browser exports `design.json`, `__aux_code.js` and, when you have code, `event.js`. Select the design and event files together to reopen. Back up existing code before placing exported files in your project's `frontend/src/win` directory.

[Video Tutorial: 10 Minutes to Get Started](https://www.bilibili.com/video/BV1ou4y1r7WS)

[Video Tutorial: 3 Minutes to Learn Custom Component Packaging](https://www.bilibili.com/video/BV1ar4y1f7Rq)

# Environment Installation

The designer and its default window project use Go 1.27.5, Wails 3.1.0 and Vue 3.5.48. Install Node.js 26.15.1 and pnpm 12.30.1 for development. Compiled applications need the platform runtime libraries.

- On Debian or Ubuntu, install `build-essential pkg-config libgtk-3-dev libwebkit2gtk-4.1-dev`. Install fonts covering the characters used by your app.
- Windows needs the Microsoft Edge WebView2 Runtime.
- macOS builds need the Xcode Command Line Tools.

```sh
npm install -g pnpm@12.30.1
go install -tags gtk3 github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 version
```

Add the Go binary directory to PATH. Build and run the designer from the repository root.

```sh
cd GoEasyDesigner
wails3 build
wails3 task run
```

# Project Creation

1. Choose NewProject in the desktop client, select the built-in Wails 3 template and enter a new directory. The template ships with the designer. The first build downloads Go and frontend dependencies.
2. Drag a Button to the window and double-click it. Add the line below inside the generated handler.
3. Press Ctrl+S or ⌘S, reopen `frontend/src/win/design.json` and double-click the button to check the code.
4. Use Run and Stop to test the application. Use Compile to create `build/bin/Window` or `build/bin/Window.exe` in the project. Start the binary directly and click the button.

```js
await Dialogs.Info({Title: '提示', Message: '祖国 你好'})
```

The template imports Dialogs from `@wailsio/runtime` in `event.js`. Keep the event insertion marker. Saving regenerates `__aux_code.js`. You can also use `wails3 dev` and `wails3 build` in the generated project. Preview shows the layout. Run the project to exercise native events.

## Run the built-in example

Select the HelloWindow example in New Project, or run `wails3 task demo` in the directory with `go.mod`. Open `build/HelloWindow/frontend/src/win/design.json` and double-click the button to inspect its event. Run the project. Each click updates the counter, reads the time from a Go service and opens a native greeting dialog.

Desktop projects use Wails 3. Electron projects can use their root npm scripts. Existing design files can still be opened. To move a design into a new window project, reuse `design.json` and port any custom Go and JavaScript bindings manually. Run only trusted projects.

See the [repository conventions](CONTRIBUTING.md) and [platform verification notes](GoEasyDesigner/VERIFICATION.md).

# Usage Instructions

### Download GoEasyDesigner

[Wails downloads](https://github.com/duolabmeng6/GoEasyDesigner/releases/latest) · [Node.js / Electron downloads](https://github.com/duolabmeng6/GoEasyDesigner/releases/tag/electron-v1.0.0) · [ElectronDesigner source](https://github.com/duolabmeng6/GoEasyDesigner/tree/ElectronDesigner)

Choose Wails for projects created with this branch. The Electron edition has its own project format and event API, with visual editing, AI project skills and the One Page Ledger example.

Interface design file location:

```
build/HelloWindow/frontend/src/win/design.json
```

### Webstorm IDE Code Jump Plugin

To experience double-clicking components in the IDE to automatically jump to the corresponding function, install the QtEasyDesigner plugin in Webstorm. In this project's files,

After installation, right-click in the IDE editor and select `Configure QtEasyDesigner`.

macOS path:
```
/Applications/GoEasyDesigner.app/Contents/MacOS/GoEasyDesigner
```

Windows path:
```
C:\GoEasyDesigner\GoEasyDesigner.exe
```

For subsequent use, open `design.json` in the editor, right-click and select `Open QtEasyDesigner`. The interface will appear.

JS code uses Webstorm IDE. Most coding should be done in JS. Use Go code only if JS cannot achieve the desired functionality.
Go code is written in Goland IDE, typically in app.go.

### Developing the designer

From the nested `GoEasyDesigner` directory, run `wails3 dev` to watch sources or `pnpm --dir frontend run dev` for browser development. Build the frontend before running Go tests. An IDE plugin can launch the executable with `文件路径=/path/to/design.json port=8080`. The built-in editor is the default. External IDE navigation is optional.

[Build guide](GoEasyDesigner/build/README.md) · [Testing and platform verification](GoEasyDesigner/VERIFICATION.md)

# Window Designer Development Cases

[Duoduo Projection Screen](https://gitee.com/duolabmeng666/projection_screen_tv) Easily project video files from MacOS and Windows to TV, similar to mobile phone screen projection, no need for NAS or other cumbersome operations. Direct file projection.

# Contribution

The contributor list is too large for the README file! All the outstanding individuals who have contributed to this project can be found here [Contributor List](https://github.com/duolabmeng6/GoEasyDesigner/graphs/contributors).
We will create a page later.

# License

This project is licensed under the [GNU Lesser General Public License (LGPL) Version 3](LICENSE). For detailed information, please refer to the license file.

# Learning and Exchange

QQ Group: 927427009

# Appreciation

If this project has been helpful to you, you can buy the author a coffee

![](README.assets/swskm.jpg)
