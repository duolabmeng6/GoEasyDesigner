import '@tailwindcss/browser'
import {createApp, h} from 'vue'
import {createPinia} from 'pinia'
import 'element-plus/dist/index.css'
import 'tdesign-vue-next/es/style/index.css'
import Helper from './Helper'
import RenderDesignComponent from './RenderDesignComponent.vue'
import {__load_data} from './win/__load_data'
import {BindWindowEvent} from './win/event'

const app = createApp({
    setup() {
        const win = __load_data()
        BindWindowEvent()
        return () => h(RenderDesignComponent, {item: win.comps.Win})
    }
})
app.component('RenderDesignComponent', RenderDesignComponent)
Helper.registerBoxComponentNames(app, 'el', import.meta.glob('./components/boxs/el/**/*.vue', {eager: true}))
Helper.registerBoxComponentNames(app, 'td', import.meta.glob('./components/boxs/td/**/*.vue', {eager: true}))
Helper.registerBoxComponentNames(app, 'tw', import.meta.glob('./components/boxs/tw/**/*.vue', {eager: true}))
app.use(createPinia())
app.mount('#app')
