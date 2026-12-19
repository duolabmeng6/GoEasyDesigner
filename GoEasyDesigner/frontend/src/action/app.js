import {nextTick, onUnmounted} from 'vue'
import {useI18n} from 'vue-i18n'
import {ElMessage, ElMessageBox} from 'element-plus'
import {useAppStore} from '@/stores/appStore.js'
import * as desktop from '@/desktop.js'
import {generateAuxiliaryCode, parentDirectory, parseDesign} from '@/core/design.js'

export const appAction = {}
let store, t
let savedCode = ''
let activeCommand = ''

appAction.init = function () {
    store = appAction.store = useAppStore()
    t = useI18n().t
    if (!store.客户端模式) return

    let timer
    const stopWatch = desktop.EventsOn('文件被修改', () => {
        clearTimeout(timer)
        timer = setTimeout(reloadEventFile, 400)
    })
    const stopOutput = desktop.EventsOn('运行命令', async text => {
        store.调试信息 += '\n' + text.trimEnd()
        await nextTick()
        const panel = store.scrollContainer
        if (panel) panel.scrollTop = panel.scrollHeight
    })
    const stopExit = desktop.EventsOn('命令结束', resetCommand)
    onUnmounted(() => {
        clearTimeout(timer)
        stopWatch()
        stopOutput()
        stopExit()
    })
}

function resetCommand() {
    activeCommand = ''
    store.运行按钮文本 = t('app.run')
    store.编译按钮文本 = t('app.compile')
}

function loadDesign(design, path = '', code = '', modified = '') {
    const dir = path ? parentDirectory(path) : ''
    const eventPath = dir ? dir + '/event.js' : ''
    Object.assign(store.项目信息, {
        设计文件路径: path,
        窗口事件文件路径: eventPath,
        辅助代码文件路径: dir ? dir + '/__aux_code.js' : '',
        项目管理目录: dir,
        项目根目录: ''
    })
    savedCode = code
    Object.assign(store.代码编辑器, {路径: eventPath, 内容: code, 文件时间: modified})
    store.项目文件列表 = []
    store.list = design
    store.当前拖拽组件数据 = store.list[0]
    store.当前组件索引 = store.list[0].id
    store.当前多选组件ID = []
    store.indexMap = {}
    store.选择夹_中间现行选中项 = '0'
    store.HistoryManager.clear()
    store.取组件列表()
}

appAction.新建 = function () {
    if (store.客户端模式) desktop.E清空文件监视()
    const name = t('componentName.Window')
    loadDesign([{
        id: '1', name, componentName: 'Window', text: name,
        top: '0', left: '0', width: '500', height: '400',
        background: 'rgba(0, 0, 0, 0.05)', noPlace: false, noDrag: true,
        disable: false, visible: true, zIndex: 0, childComponents: []
    }])
}

appAction.新建项目 = function () {
    if (!store.客户端模式) return ElMessage.info('请使用桌面客户端创建项目')
    store.显示新建项目对话框 = true
}

appAction.打开项目 = async function () {
    if (!store.客户端模式) return appAction.打开()
    const dir = await desktop.E打开选择文件夹对话框()
    if (!dir) return
    const files = await desktop.E搜索文件(dir, 'design.json')
    if (!files.length) return ElMessage.error('项目目录下没有找到 design.json')
    await appAction._打开文件加载界面(files[0])
}

appAction.打开 = async function () {
    if (store.客户端模式) {
        const path = await desktop.E打开文件对话框()
        if (path) await appAction._打开文件加载界面(path)
        return
    }
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json,.js'
    input.multiple = true
    input.onchange = async () => {
        const files = Array.from(input.files)
        const file = files.find(file => file.name === 'design.json') || files.find(file => file.name.endsWith('.json'))
        if (!file) return ElMessage.error('请选择 design.json，可同时选择 event.js')
        const events = files.find(file => file.name === 'event.js')
        const design = readDesign(await file.text())
        if (design) loadDesign(design, '', events ? await events.text() : '')
    }
    input.click()
}

function readDesign(data) {
    try {
        return parseDesign(data)
    } catch (error) {
        ElMessage.error('无法读取 design.json，' + error.message)
    }
}

async function watchProject() {
    const info = store.项目信息
    await desktop.E清空文件监视()
    info.项目根目录 = await desktop.E项目根目录(info.设计文件路径)
    await desktop.E添加文件监视(info.窗口事件文件路径)
    store.项目管理刷新()
}

appAction._打开文件加载界面 = async function (path) {
    const design = readDesign(await desktop.E读入文件(path))
    if (!design) return
    const events = parentDirectory(path) + '/event.js'
    const modified = await desktop.E取文件修改时间(events)
    const code = modified ? await desktop.E读入文件(events) : ''
    loadDesign(design, path, code, modified)
    await watchProject()
}

async function reloadEventFile() {
    const editor = store.代码编辑器
    const path = editor.路径
    if (!store.客户端模式 || !path) return
    const modified = await desktop.E取文件修改时间(path)
    if (!modified || modified === editor.文件时间) return
    const text = await desktop.E读入文件(path)
    if (path !== editor.路径) return
    if (editor.内容 !== savedCode && editor.内容 !== text) {
        ElMessage.warning('event.js 已被其他程序修改，当前编辑内容已保留')
        return
    }
    editor.文件时间 = modified
    savedCode = editor.内容 = text
}

appAction.设计区域被改变 = name => {
    if (name === '1') return reloadEventFile()
}

function download(name, text) {
    const link = document.createElement('a')
    const type = name.endsWith('.json') ? 'application/json' : 'text/javascript'
    link.href = URL.createObjectURL(new Blob([text], {type}))
    link.download = name
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

appAction.保存设计文件 = async function () {
    const design = JSON.stringify(store.list, null, 2)
    let mapping
    try {
        mapping = generateAuxiliaryCode(store.list[0].childComponents)
    } catch (error) {
        ElMessage.error(error.message)
        return false
    }
    const editor = store.代码编辑器
    if (!store.客户端模式) {
        download('design.json', design)
        download('__aux_code.js', mapping)
        if (editor.内容) download('event.js', editor.内容)
        return true
    }

    const info = store.项目信息
    const firstSave = !info.设计文件路径
    const path = info.设计文件路径 || await desktop.E保存件对话框()
    if (!path) return false
    const dir = parentDirectory(path)
    const events = firstSave ? dir + '/event.js' : info.窗口事件文件路径
    const aux = firstSave ? dir + '/__aux_code.js' : info.辅助代码文件路径
    if (editor.内容 !== savedCode) {
        const modified = await desktop.E取文件修改时间(events)
        if (modified !== editor.文件时间) {
            const overwrite = await ElMessageBox.confirm('event.js 已在外部修改，是否覆盖？', '保存')
                .then(() => true, () => false)
            if (!overwrite) return false
        }
        const code = editor.内容
        await desktop.E保存(events, code)
        savedCode = code
        editor.文件时间 = await desktop.E取文件修改时间(events)
    }
    await desktop.E保存(aux, mapping)
    await desktop.E保存(path, design)
    if (firstSave) await appAction._打开文件加载界面(path)
    ElMessage.success('已保存')
    return true
}

async function runProject(action) {
    if (!store.客户端模式) return ElMessage.info('请使用桌面客户端运行和编译项目')
    if (activeCommand === action) return desktop.E停止命令()
    if (activeCommand) return ElMessage.info('请先停止当前命令')
    if (action !== 'doctor') {
        if (!store.项目信息.项目根目录) return ElMessage.info('请先打开 Wails 3 或 Electron 项目')
        if (!await appAction.保存设计文件()) return
    }
    activeCommand = action
    if (action === 'dev') store.运行按钮文本 = t('app.stop')
    if (action === 'build') store.编译按钮文本 = t('app.stop')
    store.调试信息 = action === 'doctor' ? '运行环境检测 ...' : t(action === 'dev' ? 'app.inOperation' : 'app.inCompile')
    store.选择夹_底部现行选中项 = '1'
    try {
        const error = await desktop.E运行命令(store.项目信息.项目根目录, action)
        if (error) {
            resetCommand()
            ElMessage.error(error)
        }
    } catch {
        resetCommand()
    }
}

appAction.运行 = () => runProject('dev')
appAction.编译 = () => runProject('build')
appAction.运行环境检测 = () => runProject('doctor')
appAction.帮助 = () => {
    const url = 'https://github.com/duolabmeng6/GoEasyDesigner'
    if (store.客户端模式) desktop.BrowserOpenURL(url)
    else window.open(url)
}
appAction.下载客户端 = () => {
    const url = store.是否为window系统 ? store.window下载地址 : navigator.platform.includes('Mac') ? store.mac下载地址 : ''
    window.open(url || 'https://github.com/duolabmeng6/GoEasyDesigner/releases/latest')
}
appAction.检查更新 = () => desktop.E检查更新()

export default {appAction}
