<template>
  <el-select ref="select" v-model="当前选择的事件名称"
             class=""
             style="width: 100%; padding: 0px 6px 10px 6px;"
             @change="组件事件被选择">

    <el-option
        :label="t('attr.addEvent')"
        :value="0"
    >
      {{ $t('attr.addEvent') }}
    </el-option>
    <el-option
        v-for="(item, index) in props.eventName"
        :key="index"
        :label="item.label"
        :value="item.value"
    >
      <span style="float: left">{{ i18n.global.locale.value === '简体中文' ? item.label : item.value }}</span>
      <el-button
          v-if="props.item[`event_${item.value}`]" size="small"
          style="float: right; margin-top: 4px"
          @click.stop="delete props.item[`event_${item.value}`]"
      >删除事件
      </el-button>
    </el-option>
  </el-select>

</template>
<script setup>
import {ref} from 'vue'
import {useAppStore} from '@/stores/appStore'
import i18n from '@/i18n'

const t = i18n.global.t
const emits = defineEmits(['添加事件被选择'])
const props = defineProps(['item', 'eventName'])
const store = useAppStore()
const 当前选择的事件名称 = ref(0)
store.全局_事件名称列表 = props.eventName

function 组件事件被选择(value) {
  const event = props.eventName.find(item => item.value === value)
  if (!event) return
  emits('添加事件被选择', value, props.item)
  store.添加事件被选择(event, props.item)
  当前选择的事件名称.value = 0
}
</script>
