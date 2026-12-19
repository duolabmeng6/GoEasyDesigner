import '@tailwindcss/browser'
import './assets/main.css'

import {createApp, reactive} from 'vue'
import {createPinia} from 'pinia'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'

import Menus from 'vue3-menus';
import 'tdesign-vue-next/es/style/index.css'

import Helper from "./Helper.js"

import i18n from './i18n/index.js'

import App from './App.vue'
import {useAppStore} from '@/stores/appStore'
import RenderDesignComponent from "./components/RenderDesignComponent.vue"
import RenderDesignComponentWin from "./components/RenderDesignComponentWin.vue"
import * as ElementPlusIconsVue from '@element-plus/icons-vue'
const app = createApp(App)
app.use(createPinia())

const store = useAppStore()

store.是否为window系统 = navigator.platform.includes("Win")

app.component('RenderDesignComponent', RenderDesignComponent)
app.component('RenderDesignComponentWin', RenderDesignComponentWin)

for (const [key, component] of Object.entries(ElementPlusIconsVue)) {
    app.component(key, component)
}

const customComponents = reactive([])
app.config.globalProperties.自定义组件名称列表 = customComponents
fetch('/自定义组件/components.json')
    .then(response => response.json())
    .then(data => customComponents.push(...data.components))
    .catch(error => console.error('加载组件列表失败', error))

//注册公用组件
Helper.registerBoxComponentNames(app, '', import.meta.glob('./components/designer/public/*.vue', {eager: true}))

//注册饿了么组件
const BoxComponentNames_el = Helper.registerBoxComponentNames(app, 'el', import.meta.glob('./components/boxs/el/**/*.vue', {eager: true}))
let ComponentNameOrder = ['Button', 'TextEdit', 'Label']
ComponentNameOrder = [...new Set([...ComponentNameOrder, ...BoxComponentNames_el])]
ComponentNameOrder = ComponentNameOrder.filter(item => item !== "Container")
app.config.globalProperties.BoxComponentNames_el = ComponentNameOrder
//注册组件默认属性
const BoxComponentDefaultValue = {
    'el': Helper.registerBoxComponentDefaultValue(app, 'el', import.meta.glob('./components/boxs/el/**/*.js', {eager: true})),
    'td': Helper.registerBoxComponentDefaultValue(app, 'td', import.meta.glob('./components/boxs/td/**/*.js', {eager: true})),
    'tw': Helper.registerBoxComponentDefaultValue(app, 'tw', import.meta.glob('./components/boxs/tw/**/*.js', {eager: true}))
}
app.provide('BoxComponentDefaultValue', BoxComponentDefaultValue)

const BoxComponentNames_td = Helper.registerBoxComponentNames(app, 'td', import.meta.glob('./components/boxs/td/**/*.vue', {eager: true}))
const BoxComponentNames_tw = Helper.registerBoxComponentNames(app, 'tw', import.meta.glob('./components/boxs/tw/**/*.vue', {eager: true}))

const BoxComponentNames = {
    'system': ComponentNameOrder,
    'tdesign': BoxComponentNames_td,
    'tailwindcss': BoxComponentNames_tw,
}
app.provide('BoxComponentNames', BoxComponentNames)

// 把i18n挂在到全局

app.config.globalProperties.t = i18n.global.t

//设置全局变量 用于判断是否为设计模式
app.config.globalProperties.designMode = true

app.use(i18n)
app.use(ElementPlus)
app.use(Menus);
app.mount('#app')


