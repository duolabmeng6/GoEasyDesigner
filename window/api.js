// Only this small API crosses the renderer boundary. No Node.js globals are exposed.
export const 组件 = Object.create(null)
let edited = false
export const 窗口 = {
  get 有未保存内容() {
    return edited
  },
  set 有未保存内容(value) {
    const next = Boolean(value)
    if (next === edited) return
    window.窗口服务.标记修改(next)
    edited = next
  },
  async 读取数据() {
    const raw = await window.窗口服务.读取数据()
    return raw === null ? null : JSON.parse(raw)
  },
  async 保存数据(data) {
    return window.窗口服务.保存数据(JSON.stringify(data))
  },
  async 导出表格(rows, name = '明细') {
    return window.窗口服务.导出表格(rows, name)
  }
}
export const 弹窗 = (内容, 标题 = '提示') => window.窗口服务.弹窗(内容, 标题)
export const 确认框 = (内容, 标题 = '确认') => window.窗口服务.确认框(内容, 标题)
export const 关闭窗口 = () => window.窗口服务.关闭()
export const 输出 = (...内容) =>
  window.窗口服务.输出(
    内容.map(value => (typeof value === 'object' ? JSON.stringify(value) : String(value))).join(' ')
  )
export const 取时间 = () => new Date().toLocaleTimeString('zh-CN', {hour12: false})

export function 连接窗口(design) {
  Object.defineProperty(窗口, '标题', {
    get: () => design.window.text,
    set: value => {
      design.window.text = String(value)
      window.窗口服务.设置标题(design.window.text)
    }
  })
  for (const item of design.controls) {
    const api = Object.create(null)
    const properties = {
      文本: 'text',
      选中: 'checked',
      值: 'value',
      数据: 'rows',
      选项: 'items',
      左边: 'x',
      顶边: 'y',
      宽度: 'width',
      高度: 'height',
      禁用: 'disabled'
    }
    for (const [prop, key] of Object.entries(properties)) {
      if (!Object.hasOwn(item, key)) continue
      Object.defineProperty(api, prop, {
        enumerable: true,
        get: () => item[key],
        set: value => {
          item[key] = value
        }
      })
    }
    Object.defineProperties(api, {
      名称: {value: item.name},
      可见: {
        get: () => !item.hidden,
        set: value => {
          item.hidden = !value
        }
      },
      选中项: {get: () => (item.items ?? item.rows)?.[item.value] ?? null}
    })
    组件[item.name] = api
  }
}
