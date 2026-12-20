const {contextBridge, ipcRenderer} = require('electron')

function invoke(channel) {
  return async (...args) => {
    const result = await ipcRenderer.invoke('studio:' + channel, ...args)
    if (!result.ok) throw new Error(result.message)
    return result.data
  }
}

contextBridge.exposeInMainWorld('studio', {
  platform: process.platform,
  start: invoke('start'),
  chooseParent: invoke('choose-parent'),
  create: invoke('create'),
  open: invoke('open'),
  reload: invoke('reload'),
  compare: invoke('compare'),
  assistant: invoke('assistant'),
  installSkills: invoke('install-skills'),
  readProposal: invoke('read-proposal'),
  generate: invoke('generate'),
  cancelGeneration: () => ipcRenderer.send('studio:cancel-generation'),
  copyTask: invoke('copy-task'),
  save: invoke('save'),
  run: invoke('run'),
  stop: invoke('stop'),
  build: invoke('build'),
  reveal: invoke('reveal'),
  appearance: invoke('appearance'),
  closeSaved: () => ipcRenderer.send('studio:close-saved'),
  markDirty: value => ipcRenderer.send('studio:dirty', Boolean(value)),
  onEvent: callback => {
    const listener = (_event, data) => callback(data)
    ipcRenderer.on('studio:event', listener)
    return () => ipcRenderer.off('studio:event', listener)
  }
})
