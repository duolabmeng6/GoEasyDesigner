<template>
  <div class="studio" :data-platform="s.platform">
    <template v-if="s.ready">
      <Toolbar />
      <div v-if="s.external" class="external-alert">
        <CircleAlert :size="15" />
        项目文件在外部已更改
        <button @click="s.reload()">重新加载</button>
        <button :disabled="!!s.busy" @click="s.ai.compare()">对比改动</button>
        <button aria-label="稍后处理" title="稍后处理" @click="s.external = false"><X :size="15" /></button>
      </div>
      <div v-else-if="s.hasProposal" class="external-alert proposal-alert">
        <Sparkles :size="15" />
        收到项目修改方案
        <button :disabled="!!s.busy || !!s.ai.busy" @click="openPlan">审阅方案</button>
        <button aria-label="稍后审阅" @click="s.hasProposal = false"><X :size="15" /></button>
      </div>
      <div class="work-area">
        <main>
          <div class="design-space" :inert="s.mode === 'code'">
            <Library v-show="s.mode === 'design' && s.leftOpen" :key="s.revision" />
            <Stage />
            <Inspector v-if="s.mode === 'design' && s.rightOpen && !s.ai.open" />
          </div>
          <CodeEditor v-if="visitedCode" v-show="s.mode === 'code'" :key="s.revision" />
          <ActivityLog v-if="s.logOpen" />
        </main>
        <AssistantPanel v-if="s.ai.open" />
      </div>
      <ReviewDialog v-if="s.modal?.kind === 'review'" />
      <ProjectDialog v-else-if="s.modal" :key="s.modal.kind" />
    </template>
    <div v-else class="splash">
      <img :src="icon" alt="" width="66" />
      <strong>ElectronDesigner</strong>
      <span>{{ s.busy || '无法载入设计器，请检查模板文件后重新启动。' }}</span>
    </div>
    <transition name="toast">
      <div v-if="s.busy && !s.modal && s.ready" class="toast" role="status">
        <LoaderCircle :size="16" class="spinner" />
        {{ s.busy }}…
      </div>
      <div
        v-else-if="s.status && !s.modal"
        :key="s.status.text"
        class="toast"
        :class="{error: s.status.error}"
        role="status"
      >
        <component :is="s.status.error ? CircleAlert : CircleCheck" :size="17" />
        <span>{{ s.status.text }}</span>
        <button v-if="s.status.error" aria-label="关闭提示" @click="s.status = null"><X :size="13" /></button>
      </div>
    </transition>
  </div>
</template>

<script setup>
import {defineAsyncComponent, onBeforeUnmount, onMounted, provide, ref, watch} from 'vue'
import {CircleAlert, CircleCheck, Sparkles, LoaderCircle, X} from '@lucide/vue'
import {createStudio, studioKey} from './core/studio.js'
import icon from '../assets/icon.svg'
import Toolbar from './components/Toolbar.vue'
import Library from './components/Library.vue'
import Stage from './components/Stage.vue'
import Inspector from './components/Inspector.vue'

import ActivityLog from './components/ActivityLog.vue'
import ProjectDialog from './components/ProjectDialog.vue'

const AssistantPanel = defineAsyncComponent(() => import('./components/AssistantPanel.vue'))
const ReviewDialog = defineAsyncComponent(() => import('./components/ReviewDialog.vue'))
const CodeEditor = defineAsyncComponent(() => import('./components/CodeEditor.vue'))
const s = createStudio(window.studio)
provide(studioKey, s)
function openPlan() {
  s.ai.toggle(true)
  s.ai.prepare('read')
}
const visitedCode = ref(false)
watch(
  () => [s.mode, s.revision],
  ([mode, revision], [, previous]) => {
    if (mode === 'code') visitedCode.value = true
    else if (revision !== previous) visitedCode.value = false
  }
)
watch(
  () => [s.name, s.dirty],
  () => {
    document.title = s.name + (s.dirty ? ' · 已编辑' : '') + ' — ElectronDesigner'
  }
)
onMounted(s.init)
onBeforeUnmount(s.dispose)
</script>
