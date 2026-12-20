const {contextBridge, ipcRenderer} = require('electron')

contextBridge.exposeInMainWorld('窗口服务', {
  读取设计: () => ipcRenderer.invoke('window:design'),
  标记修改: edited => ipcRenderer.send('window:edited', edited === true),
  读取数据: () => ipcRenderer.invoke('window:data-read'),
  保存数据: raw => ipcRenderer.invoke('window:data-save', raw),
  导出表格: (rows, name) => ipcRenderer.invoke('window:csv', rows, name),
  设置标题: title => ipcRenderer.invoke('window:title', title),
  弹窗: (message, title) => ipcRenderer.invoke('window:message', String(message), String(title), false),
  确认框: (message, title) => ipcRenderer.invoke('window:message', String(message), String(title), true),
  关闭: () => ipcRenderer.invoke('window:close'),
  输出: message => ipcRenderer.invoke('window:log', String(message))
})
