import {Application, Browser, Call, Clipboard, Events, Window} from '@wailsio/runtime'
import {ElMessage} from 'element-plus'

// Match the native transports used by the Wails desktop runtime.
export const isDesktop = Boolean(window.chrome?.webview?.postMessage ||
    window.webkit?.messageHandlers?.external?.postMessage)

export function EventsOn(name, callback) {
    if (isDesktop) return Events.On(name, event => callback(event.data))
}
export const clipboardText = Clipboard.Text
export const BrowserOpenURL = Browser.OpenURL
export const Quit = Application.Quit
export const WindowMinimise = () => Window.Minimise()
export const WindowMaximise = () => Window.Maximise()
export const WindowUnmaximise = () => Window.UnMaximise()
export const WindowIsMaximised = () => Window.IsMaximised()

function bind(name) {
    return async (...args) => {
        try {
            if (!isDesktop) throw new Error('此功能需要桌面客户端')
            return await Call.ByName('main.App.' + name, ...args)
        } catch (error) {
            ElMessage.error(name + ' ' + error.message)
            throw error
        }
    }
}

export const E项目根目录 = bind('E项目根目录')
export const E取配置信息 = bind('E取配置信息')
export const E保存 = bind('E保存')
export const E发送跳转代码到ide = bind('E发送跳转代码到ide')
export const E发送跳转代码到ide_命令行方式 = bind('E发送跳转代码到ide_命令行方式')
export const E打开文件对话框 = bind('E打开文件对话框')
export const E保存件对话框 = bind('E保存件对话框')
export const E读入文件 = bind('E读入文件')
export const E文件枚举 = bind('E文件枚举')
export const E运行命令 = bind('E运行命令')
export const E停止命令 = bind('E停止命令')
export const E检查更新 = bind('E检查更新')
export const E取文件修改时间 = bind('E取文件修改时间')
export const E添加文件监视 = bind('E添加文件监视')
export const E清空文件监视 = bind('E清空文件监视')
export const E打开选择文件夹对话框 = bind('E打开选择文件夹对话框')
export const E取当前目录 = bind('E取当前目录')
export const E下载github项目 = bind('E下载github项目')
export const E文件是否存在 = bind('E文件是否存在')
export const E搜索文件 = bind('E搜索文件')
