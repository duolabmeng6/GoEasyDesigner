const {app, Menu} = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const {createProjectWindow} = require('./host.cjs')
const {validateDesign} = require('./src/model.js')

let mainWindow
app
  .whenReady()
  .then(async () => {
    const design = validateDesign(JSON.parse(fs.readFileSync(path.join(__dirname, 'design.json'), 'utf8')))
    const applicationId = app.isPackaged ? require('./package.json').dataId || app.getName() : undefined
    app.setName(design.window.text)
    if (process.platform !== 'darwin') Menu.setApplicationMenu(null)
    mainWindow = await createProjectWindow(__dirname, design, {
      applicationId,
      onClose: () => {
        mainWindow = null
      }
    })
  })
  .catch(error => {
    require('electron').dialog.showErrorBox('无法打开窗口', error.message)
    app.quit()
  })
app.on('activate', () => {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.focus()
})
app.on('window-all-closed', () => app.quit())
