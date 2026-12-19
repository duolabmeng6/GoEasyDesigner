# 维护 ElectronDesigner

从[安装与常用命令](README.md#从源码开发)开始。修改主进程、预加载脚本或模板后，重启开发进程。提交前用 `pnpm run format` 整理格式，再运行 `pnpm run check`。

## 保护用户项目

- 打开项目时只读取数据。保存失败、取消和磁盘冲突都要保留手写代码、换行及事件绑定。异步保存成功后，只标记实际写入的版本。
- 保留沙箱与上下文隔离。IPC 只接受目标窗口的主框架。预加载脚本逐项暴露操作，禁止开放通用文件写入、任意命令执行和原始 IPC 对象。
- 一次拖动只应产生一条撤销记录。仅在窗口、顺序和其他控件都未变化时，才可向 `commit` 传单个控件。改动交互性能时[对照两个构建](docs/PERFORMANCE.md)，保留慢样本。

## 增加控件

在 `window/src/model.js` 定义控件，把最常用的事件排在第一位，供双击生成代码。用 `KitNode.vue` 共用设计和运行外观。检查设计时的选择与拖动、预览时的交互和运行时的中文事件。核对浅色及深色外观、键盘焦点、禁用状态和中文无障碍名称。

用旅行清单或独立示例展示新行为。修改可保存的属性或中文 API 时更新[项目格式](docs/FORMAT.md)。不兼容的改动需说明版本号、旧项目处理方式和数据恢复办法。

## 验证与交付

- 变更模板依赖后执行 `pnpm --dir window install --lockfile-only`。用 `node scripts/demo.mjs <仓库外的父目录> <新项目名>` 生成项目，在新目录执行 `pnpm install --frozen-lockfile` 和 `pnpm run package`。移出产物再独立启动。
- [桌面验收](docs/VERIFICATION.md)覆盖从拖入按钮、双击写事件到独立启动的完整流程。无显示器的 Linux 主机可在打包后使用 `xvfb-run -a -s '-screen 0 1536x1016x24' dbus-run-session -- pnpm run test:packaged`，系统依赖见[工作流](.github/workflows/electron-desktop.yml)。
- 更换图标时修改 `assets/*.svg`，安装 Inkscape 和 ImageMagick 后执行 `pnpm run icons`。
- 可执行包、录屏、用户项目和本机配置保存在仓库外。公开发布、证书签名、版本标签和合并需另行决定。
