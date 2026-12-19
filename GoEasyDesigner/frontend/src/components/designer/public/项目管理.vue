<template>
  <el-tree :data="store.项目文件列表" @node-click="openFile"/>
</template>

<script setup>
import {useAppStore} from '@/stores/appStore'
import {appAction} from '@/action/app'
import {ElMessage} from 'element-plus'

const store = useAppStore()

function openFile(file) {
  if (file.label === 'event.js') {
    store.选择夹_中间现行选中项 = '1'
  } else if (file.label === 'design.json') {
    if (file.path.replaceAll('\\', '/') === store.项目信息.设计文件路径.replaceAll('\\', '/')) {
      store.选择夹_中间现行选中项 = '0'
    } else {
      appAction._打开文件加载界面(file.path)
    }
  } else {
    ElMessage.info(file.label === '__aux_code.js' ? '保存设计时自动生成辅助代码' : file.path)
  }
}
</script>
