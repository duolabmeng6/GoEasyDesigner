<template>
  <dialog
    ref="dialog"
    :class="{withTemplates: create && !copying}"
    aria-labelledby="dialog-title"
    @cancel.prevent="cancel"
  >
    <form v-if="create" class="new-project" @submit.prevent="s.create()">
      <h2 id="dialog-title">{{ copying ? '保存为新项目' : '新建项目' }}</h2>
      <div v-if="!copying" class="template-choices">
        <button
          v-for="[type, title, detail] in templates"
          :key="type"
          type="button"
          class="template-card"
          :aria-pressed="model.template === type"
          :data-template="type"
          @click="choose(type)"
        >
          <span class="template-thumb">
            <span>
              <i></i>
              <i></i>
              <i></i>
            </span>
            <Landscape v-if="type === 'hello'" art="morning" />
            <span v-else-if="type === 'gallery'" class="travel-thumb">
              <Landscape art="forest" />
              <i></i>
              <i></i>
              <i></i>
            </span>
            <span v-else-if="type === 'ledger'" class="ledger-thumb" aria-hidden="true">
              <i></i>
              <i></i>
              <i></i>
              <i></i>
              <i></i>
            </span>
            <Plus v-else :size="23" />
          </span>
          <b>{{ title }}</b>
          <small>{{ detail }}</small>
          <CircleCheck v-if="model.template === type" :size="17" />
        </button>
      </div>
      <label class="dialog-field">
        <span>项目名称</span>
        <input
          ref="name"
          v-model="model.name"
          required
          maxlength="64"
          aria-label="项目名称"
          data-testid="project-name"
          @input="model.error = ''"
        />
      </label>
      <div class="dialog-field">
        <span>存储位置</span>
        <button
          type="button"
          class="folder-picker"
          :title="s.parent"
          :disabled="!!s.busy"
          @click="s.chooseParent()"
        >
          <Folder :size="16" />
          <span>{{ s.parent }}</span>
          <b>选择…</b>
        </button>
      </div>
      <p v-if="model.error" class="danger" role="alert">{{ model.error }}</p>
      <p v-else>将在所选位置创建独立的 Electron 和 Vue 3 项目文件夹。</p>
      <footer>
        <button type="button" class="action" :disabled="!!s.busy" @click="cancel">取消</button>
        <button
          type="submit"
          class="action primary"
          data-testid="create-project"
          :disabled="!model.name.trim() || !!s.busy"
        >
          {{ s.busy || (copying ? '保存' : '创建') }}
        </button>
      </footer>
    </form>
    <div v-else class="confirmation">
      <img :src="icon" alt="" width="54" height="54" />
      <h2 id="dialog-title">{{ model.title }}</h2>
      <p>{{ descriptions[model.kind] }}</p>
      <footer>
        <button v-if="model.kind === 'discard'" class="action destructive" @click="s.finishModal('discard')">
          不保存
        </button>
        <button v-if="model.kind === 'conflict'" class="action destructive" @click="s.finishModal(true)">
          覆盖磁盘文件
        </button>
        <span class="spacer"></span>
        <button class="action" @click="cancel">取消</button>
        <button
          v-if="model.kind === 'discard'"
          class="action primary"
          autofocus
          @click="s.finishModal('save')"
        >
          保存
        </button>
        <button v-else-if="model.kind === 'reload'" class="action primary" @click="s.finishModal(true)">
          重新加载
        </button>
        <button v-else class="action primary" autofocus @click="s.finishModal('copy')">保存副本</button>
      </footer>
    </div>
  </dialog>
</template>

<script setup>
import {inject, onMounted, ref} from 'vue'
import {CircleCheck, Folder, Plus} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
import icon from '../../assets/icon.svg'
import Landscape from '../../window/src/Landscape.vue'

const s = inject(studioKey)
const model = s.modal
const create = model.kind === 'create'
const copying = model.template === 'copy'
const dialog = ref()
const name = ref()
const templates = [
  ['blank', '空白窗口', '从第一个控件开始'],
  ['hello', '问候卡片', '中文弹窗与计数'],
  ['gallery', '旅行清单', '全部控件联动示例'],
  ['ledger', '一页账本', '本机存档与表格导出']
]
const descriptions = {
  discard: '“' + s.name + '”的设计与事件代码已更改。切换项目前可以保存这些更改。',
  conflict: '在其他编辑器中修改的内容会被覆盖。你可以把当前工作保存到新文件夹。',
  reload: '重新加载会放弃设计器中未保存的更改，并重新读取设计文件和事件代码。'
}
function choose(type) {
  model.template = type
  if (
    model.name === '我的应用' ||
    templates.some(([kind, title]) => kind !== 'blank' && model.name === title)
  )
    model.name = type === 'blank' ? '我的应用' : templates.find(row => row[0] === type)[1]
}
function cancel() {
  if (!s.busy) s.finishModal(false)
}
onMounted(() => {
  dialog.value.showModal()
  name.value?.focus()
  name.value?.select()
})
</script>
