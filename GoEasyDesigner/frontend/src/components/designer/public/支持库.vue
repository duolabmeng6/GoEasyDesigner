<template>
  <el-tree
      :data="store.支持库列表"
      @node-click="handleNodeClick"/>

</template>

<script setup>
import wails3 from '@/helpDoc/wails3.json'

import {useAppStore} from "@/stores/appStore";
const store = useAppStore()

const handleNodeClick = (data) => {
  if (data.doc !== undefined) {
    store.帮助信息 = `
方法名：${data.label} <br>
调用格式：${data.help}<br>
详细帮助：${data.doc} <br>`
  } else {
    store.帮助信息 = data.help
  }
}
store.支持库列表 = [
  {
    label: 'Wails 3 (JS)',
    help: "import {Call, Dialogs, Events, Window} from '@wailsio/runtime'",
    children: wails3,
  },
  {
    label: '易函数(Goefun)中文函数支持库 (GO)',
    help: '打开 https://github.com/duolabmeng6/goefun 学习并使用 该库可以用于app.go代码的编码 ，它提供了强大而易于使用的函数，它完整封装了易语言核心支持库的所有功能，同时提供简单易用的函数。',
  },
]


</script>