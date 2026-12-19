const {app, BrowserWindow, Menu, dialog, shell, nativeTheme} = require('electron')
const {join, basename} = require('node:path')
const fs = require('node:fs/promises')
const {createProject, openProject, saveProject, initialData, watchProject} = require('./projects.cjs')
const {createProjectWindow} = require('../window/host.cjs')
const {packageProject} = require('../window/package.cjs')

const isMac = process.platform === 'darwin'
const isWindows = process.platform === 'win32'
let studio
let running
let project
let stopWatching
let parent
let recents = []
let recentFile
let lastBinary
let dirty = false
let busy = false
let launchingPath = process.argv.find(value => value.startsWith('--open='))?.slice(7)

function notify(type, value) {
  if (studio && !studio.isDestroyed()) studio.webContents.send('studio:event', {type, value})
}

async function activate(next) {
  stopWatching?.()
  project = next
  dirty = false
  lastBinary = undefined
  const {dir, design, code} = project
  if (dir) {
    recents = [dir, ...recents.filter(item => item !== dir)].slice(0, 8)
    await fs.writeFile(recentFile, JSON.stringify(recents)).catch(error => notify('log', error.message))
    try {
      stopWatching = watchProject(next, error => {
        if (project === next) notify('external', error)
      })
    } catch (error) {
      notify('log', '无法监视文件，保存前会重新检查。' + error.message)
    }
  }
  const json = project.raw?.[0] ?? JSON.stringify(design)
  return {dir, name: dir ? basename(dir) : '问候卡片', json, code, recents, parent}
}

async function startup() {
  if (launchingPath) {
    try {
      return await activate(await openProject(launchingPath))
    } catch (error) {
      notify('log', error.message)
    } finally {
      launchingPath = undefined
    }
  }
  return activate({dir: '', ...(await initialData('hello'))})
}

function readSnapshot({json, code}) {
  if (typeof json !== 'string' || Buffer.byteLength(json) > 8 * 1024 * 1024)
    throw new Error('设计文件无效或超过 8 MB')
  return {design: JSON.parse(json), code}
}

function ensureProject() {
  if (!project?.dir) throw new Error('请先保存项目')
  return project
}

function checkStopped() {
  if (running && !running.isDestroyed()) throw new Error('请先停止正在运行的项目')
}

function bindWorkspace(win) {
  const contents = win.webContents
  const trusted = event => event.senderFrame === contents.mainFrame
  function handle(name, action) {
    contents.ipc.handle('studio:' + name, async (event, ...args) => {
      if (!trusted(event)) return {ok: false, message: '拒绝非主窗口请求'}
      if (busy) return {ok: false, message: '当前操作尚未完成'}
      busy = true
      try {
        return {ok: true, data: await action(...args)}
      } catch (error) {
        return {ok: false, message: error.message}
      } finally {
        busy = false
      }
    })
  }
  contents.ipc.on('studio:dirty', (event, value) => {
    if (!trusted(event)) return
    dirty = Boolean(value)
    if (isMac) win.setDocumentEdited(dirty)
  })
  handle('start', startup)
  handle('choose-parent', async () => {
    const result = await dialog.showOpenDialog(win, {
      title: '选择项目存放位置',
      properties: ['openDirectory', 'createDirectory'],
      defaultPath: parent
    })
    if (!result.canceled) parent = result.filePaths[0]
    return parent
  })
  handle('create', async (name, kind, snapshot) => {
    checkStopped()
    const data = kind === 'copy' ? readSnapshot(snapshot) : await initialData(kind, name)
    return activate(await createProject(parent, name, data))
  })
  handle('open', async recent => {
    checkStopped()
    let chosen
    if (Number.isInteger(recent) && recents[recent]) {
      chosen = recents[recent]
    } else {
      const result = await dialog.showOpenDialog(win, {
        title: '打开窗口项目中的 design.json',
        defaultPath: parent,
        properties: ['openFile'],
        filters: [{name: 'ElectronDesigner 设计文件', extensions: ['json']}]
      })
      if (result.canceled) return null
      chosen = result.filePaths[0]
      if (basename(chosen) !== 'design.json') throw new Error('请选择项目目录中的 design.json')
    }
    return activate(await openProject(chosen))
  })
  handle('reload', async () => activate(await openProject(ensureProject().dir)))
  handle('save', async (snapshot, force) =>
    saveProject(ensureProject(), readSnapshot(snapshot), force === true)
  )
  handle('run', async () => {
    checkStopped()
    const current = ensureProject()
    const child = await createProjectWindow(current.dir, current.design, {
      onClose: closed => {
        if (running === closed) {
          running = null
          notify('stopped')
        }
      },
      onLog: text => notify('log', text)
    })
    if (child.isDestroyed()) throw new Error('项目窗口已关闭')
    running = child
  })
  handle('stop', () => {
    if (running && !running.isDestroyed()) running.close()
  })
  handle('build', async () => {
    const {dir} = ensureProject()
    const result = await packageProject(dir, process.execPath, basename(dir), text => notify('log', text))
    lastBinary = result.binary
    return result
  })
  handle('reveal', async which => {
    const {dir} = ensureProject()
    if (which === 'app' && lastBinary) shell.showItemInFolder(lastBinary)
    else {
      const error = await shell.openPath(dir)
      if (error) throw new Error(error)
    }
  })
  handle('appearance', source => {
    if (!['system', 'light', 'dark'].includes(source)) throw new Error('未知外观')
    nativeTheme.themeSource = source
    if (isWindows)
      win.setTitleBarOverlay({symbolColor: nativeTheme.shouldUseDarkColors ? '#f7f7fa' : '#242429'})
  })
}

function macMenu() {
  if (!isMac) return null
  const command = (label, accelerator, action) => ({
    label,
    accelerator,
    click: () => {
      studio?.focus()
      notify('command', action)
    }
  })
  return Menu.buildFromTemplate([
    {role: 'appMenu'},
    {
      label: '文件',
      submenu: [
        command('新建项目…', 'Cmd+N', 'new'),
        command('打开项目…', 'Cmd+O', 'open'),
        command('保存', 'Cmd+S', 'save'),
        command('另存为…', 'Shift+Cmd+S', 'saveAs'),
        {type: 'separator'},
        {role: 'close', label: '关闭窗口'}
      ]
    },
    {role: 'editMenu', label: '编辑'},
    {
      label: '项目',
      submenu: [command('运行或停止', 'Cmd+R', 'run'), command('打包', 'Shift+Cmd+B', 'build')]
    },
    {role: 'windowMenu', label: '窗口'}
  ])
}

async function createStudio() {
  const win = new BrowserWindow({
    icon: join(__dirname, '../assets/icon.png'),
    title: 'ElectronDesigner',
    width: 1440,
    height: 920,
    minWidth: 1040,
    minHeight: 670,
    show: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#202124' : '#f6f7fa',
    titleBarStyle: isMac ? 'hiddenInset' : isWindows ? 'hidden' : 'default',
    ...(isMac && {trafficLightPosition: {x: 18, y: 22}}),
    ...(isWindows && {
      titleBarOverlay: {
        color: '#00000000',
        symbolColor: nativeTheme.shouldUseDarkColors ? '#f7f7fa' : '#242429',
        height: 54
      }
    }),
    webPreferences: {
      preload: join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })
  studio = win
  bindWorkspace(win)
  win.webContents.setWindowOpenHandler(() => ({action: 'deny'}))
  win.webContents.on('will-navigate', event => event.preventDefault())
  win.webContents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  win.on('close', event => {
    if (busy) {
      event.preventDefault()
      notify('log', '操作完成后可以关闭窗口')
      return
    }
    if (
      dirty &&
      dialog.showMessageBoxSync(win, {
        type: 'warning',
        buttons: ['继续编辑', '放弃更改'],
        defaultId: 0,
        cancelId: 0,
        message: '项目有未保存的更改',
        detail: '放弃更改会丢失上次保存后的设计和代码。'
      }) !== 1
    ) {
      event.preventDefault()
      return
    }
    if (running && !running.isDestroyed()) running.destroy()
  })
  win.on('closed', () => {
    stopWatching?.()
    studio = null
  })
  await win.loadFile(join(__dirname, '../dist/index.html'))
  win.show()
}

app.setName('ElectronDesigner')
app
  .whenReady()
  .then(async () => {
    parent = join(app.getPath('documents'), 'ElectronDesigner')
    recentFile = join(app.getPath('userData'), 'projects.json')
    try {
      const saved = JSON.parse(await fs.readFile(recentFile, 'utf8'))
      if (Array.isArray(saved)) recents = saved.filter(path => typeof path === 'string').slice(0, 8)
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('近期项目暂不可用', error.message)
    }
    Menu.setApplicationMenu(macMenu())
    await createStudio()
  })
  .catch(error => {
    dialog.showErrorBox('ElectronDesigner 启动失败', error.message)
    app.quit()
  })
app.on('activate', () => {
  if (app.isReady() && !studio) createStudio()
})
app.on('window-all-closed', () => {
  if (!isMac) app.quit()
})
