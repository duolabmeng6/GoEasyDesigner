// The inspector and review panel use the same localized values. Keep numeric
// options numeric so the inspector writes the same type to design.json.
export const themes = {system: '跟随系统', light: '浅色', dark: '深色'}

export const propertyOptions = {
  theme: Object.entries(themes),
  variant: [
    ['primary', '主要'],
    ['secondary', '标准'],
    ['plain', '无边框'],
    ['destructive', '危险操作']
  ],
  icon: [
    ['', '无'],
    ['send', '纸飞机'],
    ['plus', '添加'],
    ['heart', '心形'],
    ['check', '勾选'],
    ['star', '星标'],
    ['share', '分享']
  ],
  weight: [
    [400, '常规'],
    [500, '中等'],
    [600, '半粗'],
    [700, '粗体']
  ],
  align: [
    ['left', '左对齐'],
    ['center', '居中'],
    ['right', '右对齐']
  ],
  art: [
    ['morning', '山湖晨曦'],
    ['night', '静谧夜色'],
    ['forest', '青山湖畔']
  ]
}

export const propertyLabels = {
  name: '名称',
  parent: '父级',
  text: '文本',
  x: '左边',
  y: '顶边',
  width: '宽度',
  height: '高度',
  events: '事件',
  background: '背景色',
  color: '颜色',
  accent: '强调色',
  weight: '字重',
  size: '字号',
  disabled: '禁用',
  hidden: '隐藏',
  items: '选项',
  value: '值',
  page: '页面',
  theme: '主题',
  icon: '图标',
  variant: '样式',
  placeholder: '占位符',
  radius: '圆角',
  checked: '选中',
  align: '对齐',
  type: '类型',
  art: '插图',
  resizable: '允许调整大小',
  password: '密码显示',
  group: '分组名称',
  min: '最小值',
  max: '最大值',
  step: '步长',
  border: '边框',
  columns: '表头',
  rows: '行数据'
}
