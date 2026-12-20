import {createApp, h, reactive} from 'vue'
import KitSurface from '../../window/src/KitSurface.vue'
import './preview.css'

// Deliberately do not import the window entry point, api.js or event.js.
const design = reactive(JSON.parse(document.getElementById('design').textContent))
const win = design.window
document.title = win.text + ' · 界面预览'
createApp({
  render: () =>
    h('main', [
      h('section', {style: {width: win.width + 'px'}}, [
        h('header', [h('i'), h('b', win.text)]),
        h(KitSurface, {design})
      ]),
      h('footer', win.width + ' × ' + win.height + ' · 界面预览 · 事件未执行')
    ])
}).mount('#app')
