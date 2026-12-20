const {app, BrowserWindow, dialog} = require('electron')
const {randomUUID} = require('node:crypto')
const path = require('node:path')
const {dataFile, openData, exportTable} = require('./data.cjs')

const edited = new WeakSet()

// A project can ask for a native confirmation but cannot prevent the user
// from closing it. The same check protects a child when its designer exits.
function canCloseProject(win) {
  if (!edited.has(win)) return true
  const decision = dialog.showMessageBoxSync(win, {
    type: 'warning',
    title: '仍有未保存的内容',
    message: '要放弃尚未保存的内容并关闭窗口吗？',
    detail: '继续编辑可以返回窗口保存。放弃后，这些改动将丢失。',
    buttons: ['继续编辑', '放弃并关闭'],
    cancelId: 0,
    defaultId: 0,
    noLink: true
  })
  if (decision === 1) return true
  if (!win.isDestroyed()) win.focus()
  return false
}

// Each application has its own in-memory session and sender-scoped IPC handlers.
// Opening a project in the designer never imports its main process or event code.
async function createProjectWindow(directory, design, {onClose, onLog, applicationId} = {}) {
  const options = design.window
  const win = new BrowserWindow({
    title: options.text,
    icon: path.join(directory, 'icon.png'),
    width: options.width,
    height: options.height,
    useContentSize: true,
    resizable: options.resizable,
    maximizable: options.resizable,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: options.theme === 'dark' ? '#1c1c1e' : '#ffffff',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      partition: 'project-' + randomUUID(),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true
    }
  })

  const contents = win.webContents
  contents.setWindowOpenHandler(() => ({action: 'deny'}))
  contents.session.setPermissionRequestHandler((_wc, _permission, callback) => callback(false))
  contents.session.setPermissionCheckHandler(() => false)
  contents.on('will-navigate', event => event.preventDefault())
  contents.on('will-attach-webview', event => event.preventDefault())
  contents.on('page-title-updated', event => event.preventDefault())
  contents.on('render-process-gone', (_event, details) => {
    if (details.reason !== 'clean-exit') onLog?.('窗口进程已退出，' + details.reason)
    if (!win.isDestroyed()) win.destroy()
  })

  const handle = (key, fn) =>
    contents.ipc.handle(key, (event, ...args) => {
      if (event.senderFrame !== contents.mainFrame) throw new Error('仅主窗口可使用此接口')
      return fn(...args)
    })
  const data = openData(dataFile(app.getPath('userData'), directory, applicationId))
  contents.ipc.on('window:edited', (event, value) => {
    if (event.senderFrame !== contents.mainFrame || typeof value !== 'boolean') return
    if (value) edited.add(win)
    else edited.delete(win)
    if (process.platform === 'darwin') win.setDocumentEdited(value)
  })
  win.on('close', event => {
    if (!canCloseProject(win)) event.preventDefault()
  })
  handle('window:data-read', () => data.read())
  handle('window:data-save', raw => data.save(raw))
  handle('window:csv', (rows, name) => exportTable(dialog, win, rows, name))
  handle('window:design', () => design)
  handle('window:title', title => win.setTitle(String(title).slice(0, 200)))
  handle('window:close', () => {
    setImmediate(() => {
      if (!win.isDestroyed()) win.close()
    })
    return true
  })
  handle('window:message', async (message, title, confirm) => {
    const result = await dialog.showMessageBox(win, {
      type: confirm ? 'question' : 'info',
      title: String(title).slice(0, 128),
      message: String(message).slice(0, 10000),
      buttons: confirm ? ['确定', '取消'] : ['确定'],
      cancelId: confirm ? 1 : 0,
      defaultId: confirm ? 1 : 0,
      noLink: true
    })
    return result.response === 0
  })
  handle('window:log', text => onLog?.(String(text).slice(0, 3000)))
  win.once('closed', () => {
    try {
      data.close()
    } finally {
      onClose?.(win)
    }
  })
  try {
    await win.loadFile(path.join(directory, 'index.html'))
    if (!win.isDestroyed()) win.show()
    return win
  } catch (error) {
    if (!win.isDestroyed()) win.destroy()
    throw error
  }
}

module.exports = {createProjectWindow, canCloseProject}
