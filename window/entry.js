import {mountWindow} from './dist/window.js'
import {连接窗口} from './api.js'

function report(error) {
  const message = error?.message ?? String(error)
  window.窗口服务.输出(message)
  const box = document.createElement('div')
  box.className = 'runtime-error'
  box.textContent = '事件执行出错，' + message
  box.setAttribute('role', 'alert')
  box.onclick = () => box.remove()
  document.body.append(box)
}

window.addEventListener('error', event => report(event.error || event.message))
window.addEventListener('unhandledrejection', event => report(event.reason))

try {
  const design = await window.窗口服务.读取设计()
  const handlers = await import('./event.js')
  mountWindow(design, handlers, 连接窗口, report)
} catch (error) {
  report(error)
}
