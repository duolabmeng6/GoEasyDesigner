import {createApp, h, reactive} from 'vue'
import {ROOT} from './model.js'
import KitSurface from './KitSurface.vue'
import './runtime.css'

export function mountWindow(data, handlers, connect, report) {
  const design = reactive(data)
  connect(design)
  async function dispatch(item, event, value) {
    const name = item.events[event]
    if (!name) return
    try {
      const handler = handlers[name]
      if (typeof handler !== 'function') throw new Error('event.js 中未导出 ' + name)
      await handler({名称: item.name, 类型: event, 值: value, 标识: item.id})
    } catch (error) {
      report(error)
    }
  }
  const app = createApp({
    render: () => h(KitSurface, {design, parent: ROOT, onAction: dispatch})
  })
  app.config.errorHandler = report
  app.mount('#app')
  dispatch(design.window, 'load')
  window.addEventListener('beforeunload', () => dispatch(design.window, 'close'), {once: true})
}
