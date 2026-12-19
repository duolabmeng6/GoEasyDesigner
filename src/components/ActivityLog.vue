<template>
  <section class="activity-log" aria-label="运行日志">
    <header>
      <SquareTerminal :size="15" />
      <strong>运行日志</strong>
      <span v-if="s.running" class="run-state">
        <i></i>
        运行中
      </span>
      <div class="spacer"></div>
      <button
        v-if="s.buildResult"
        class="tool-action blue"
        data-testid="show-package"
        :title="s.buildResult.binary"
        @click="s.reveal('app')"
      >
        <FolderOpen :size="14" />
        显示打包结果
      </button>
      <button class="icon-button small" title="清空日志" aria-label="清空日志" @click="s.logs = []">
        <Trash2 :size="14" />
      </button>
      <button class="icon-button small" title="关闭日志" aria-label="关闭日志" @click="s.logOpen = false">
        <X :size="15" />
      </button>
    </header>
    <div ref="log" class="log-lines" role="log">
      <div v-if="!s.logs.length" class="subtle">运行项目后，可在此查看「输出」的内容。</div>
      <div v-for="(line, i) in s.logs" :key="i" :class="{danger: line.error}">
        <time>{{ line.time }}</time>
        <span>{{ line.text }}</span>
      </div>
    </div>
  </section>
</template>

<script setup>
import {inject, onMounted, ref, watch} from 'vue'
import {FolderOpen, SquareTerminal, Trash2, X} from '@lucide/vue'
import {studioKey} from '../core/studio.js'
const s = inject(studioKey)
const log = ref()
function scroll() {
  log.value.scrollTop = log.value.scrollHeight
}
onMounted(scroll)
watch(() => s.logs.at(-1), scroll, {flush: 'post'})
</script>
