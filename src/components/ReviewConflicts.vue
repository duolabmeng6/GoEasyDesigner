<template>
  <section class="review-warning" aria-label="冲突处理">
    <div class="conflict-heading">
      <CircleAlert :size="15" />
      <span role="status">
        <template v-if="item.replace">无法合并，请选择要保留的完整项目。</template>
        <template v-else-if="remaining">还有 {{ remaining }} 处需要选择来源，其余改动自动合并。</template>
        <template v-else>已选完 {{ item.choices.length }} 处冲突，请检查合并结果。</template>
      </span>
      <template v-if="item.choices.length > 1">
        <button class="ai-link" :disabled="busy" @click="choose('local')">全部用本地</button>
        <button class="ai-link" :disabled="busy" @click="choose('disk')">全部用磁盘</button>
      </template>
      <template v-if="pages > 1">
        <button class="icon-button small" aria-label="上一页冲突" :disabled="!page" @click="page--">
          <ChevronLeft :size="15" />
        </button>
        <span>{{ page + 1 }} / {{ pages }}</span>
        <button
          class="icon-button small"
          aria-label="下一页冲突"
          :disabled="page + 1 >= pages"
          @click="page++"
        >
          <ChevronRight :size="15" />
        </button>
      </template>
    </div>
    <div class="conflict-row" v-for="row in rows" :key="row.key" role="group" :aria-label="label(row)">
      <span :title="label(row)">{{ label(row) }}</span>
      <button
        v-for="(name, side) of sources"
        :key="side"
        :aria-label="name"
        :aria-pressed="row.selected === side"
        :title="item.replace ? name : value(row[side])"
        :disabled="busy"
        @click="choose(side, row.key)"
      >
        <Check v-if="row.selected === side" :size="13" />
        {{ name }}
        <span v-if="!item.replace">{{ value(row[side]) }}</span>
      </button>
    </div>
  </section>
</template>

<script setup>
import {computed, ref, watch} from 'vue'
import {Check, ChevronLeft, ChevronRight, CircleAlert} from '@lucide/vue'

const props = defineProps({item: Object, busy: Boolean, localize: Function})
const emit = defineEmits(['resolve'])
const sources = {local: '保留本地', disk: '使用磁盘'}
const size = 3
const page = ref(0)
const pages = computed(() => Math.ceil(props.item.choices.length / size))
const rows = computed(() => props.item.choices.slice(page.value * size, (page.value + 1) * size))
const remaining = computed(() => props.item.choices.filter(c => !c.selected).length)
watch(pages, count => {
  page.value = Math.max(0, Math.min(page.value, count - 1))
})

function label(row) {
  return props.item.replace ? row.label : props.localize(row.label)
}
function value(input) {
  if (input === undefined) return '已删除'
  if (typeof input === 'boolean') return input ? '是' : '否'
  if (Array.isArray(input)) return input.length + ' 项'
  if (input && typeof input === 'object') return input.name || '已修改'
  const text = String(input).trim()
  if (!text) return '空'
  return text.length > 500 ? text.slice(0, 500) + '…' : text
}
function choose(side, key) {
  const decisions = new Map()
  for (const choice of props.item.choices) {
    decisions.set(choice.key, !key || choice.key === key ? side : choice.selected)
  }
  emit('resolve', decisions, key)
}
</script>
