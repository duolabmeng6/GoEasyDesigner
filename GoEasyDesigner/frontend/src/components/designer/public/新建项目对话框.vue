<template>
  <el-dialog
      title="创建项目"
      width="50%"
  >
    <el-form label-position="top"
             label-width="200px">
      <el-form-item label="选择模板">
        <t-select
            v-model="项目URL"
            :options="options"
            placeholder="请选择模板项目"
        ></t-select>

      </el-form-item>
      <el-form-item v-if="!['wails3', 'hello'].includes(项目URL)" label="模板项目地址">
        <el-input v-model="项目URL"/>
      </el-form-item>
      <el-form-item v-if="项目URL.startsWith('https://')" label="GitHub镜像加速">
        <t-select
            v-model="GitHub镜像加速"
            :options="options2"
            placeholder="请选择是否需要加速"
        ></t-select>
      </el-form-item>
      <el-form-item label="项目目录">
        <el-input v-model="当前项目目录"/>
        <el-button @click="选择目录">选择目录</el-button>
      </el-form-item>

      <el-form-item label="项目名称">
        <el-input v-model="项目名称"/>
      </el-form-item>


    </el-form>
    <template #footer>
      <span class="dialog-footer">
        <el-button @click="emits('关闭')">关闭</el-button>
        <el-button type="primary" @click="创建项目事件">
          创建项目
        </el-button>
      </span>
    </template>
  </el-dialog>
</template>

<script setup>
import { onMounted, ref, watch} from "vue";
import {useAppStore} from "@/stores/appStore";
import * as desktop from "@/desktop.js";
import {ElMessage} from "element-plus";
import {appAction} from "@/action/app";

const store = useAppStore();
const emits = defineEmits(["创建项目", "关闭"]);

const options = ref([
  {label: "内置窗口项目 (Wails 3)", value: "wails3"},
  {label: '你好，窗口示例 (Wails 3)', value: 'hello'},
  {label: 'Electron 示例项目', value: "https://github.com/duolabmeng6/electron-template-easy-desinger"},
  {label: '自定义 GitHub 项目或 ZIP 文件', value: ""},
]);

const options2 = [
  {label: '不需要', value: ""},
  {label: 'https://mirror.ghproxy.com/', value: "https://mirror.ghproxy.com/"},
];


const 项目URL = ref(options.value[0].value);
let 当前项目目录 = ref("");
let 项目目录 = ref("");
let 项目名称 = ref("myproject");
let GitHub镜像加速 = ref("");

onMounted(async () => {
  if (!desktop.isDesktop) return
  项目目录.value = await desktop.E取当前目录();
  const files = await desktop.E搜索文件(项目目录.value + '/TemplateProject', '.zip')
  for (const path of files || []) {
    const name = path.replaceAll('\\', '/').split('/').pop().replace(/\.zip$/i, '')
    options.value.push({label: '本地项目-' + name, value: path})
  }
})

watch([项目名称, 项目目录], ([name, dir]) => {
  当前项目目录.value = dir + '/' + name
})

const 选择目录 = async () => {
  const result = await desktop.E打开选择文件夹对话框();
  if (result !== "") {
    项目目录.value = result;
  }
};

async function 创建项目事件() {
  if (!项目名称.value.trim() || /[\\/]/.test(项目名称.value) || !项目URL.value) {
    return ElMessage.error("请填写有效的项目名和模板")
  }
  if (await desktop.E文件是否存在(当前项目目录.value)) {
    ElMessage({
      message: '项目目录已经存在',
      type: 'error',
    });
    return
  }
  let pjurl = 项目URL.value
  if (项目URL.value.startsWith("https://")) {
    pjurl = GitHub镜像加速.value + 项目URL.value
  }

  let ret = await desktop.E下载github项目(pjurl, 当前项目目录.value)
  if (ret !== 'success') {
    ElMessage({
      message: '项目创建失败' + ret,
      type: 'error',
    });
    return
  }
  // 搜索 design.json 文件
  let files = await desktop.E搜索文件(当前项目目录.value, "design.json")
  if (files.length === 0) {
    ElMessage({
      message: '项目目录下没有找到design.json文件',
      type: 'error',
    });
    return
  }
  await appAction._打开文件加载界面(files[0])
  emits('关闭')

}

</script>
