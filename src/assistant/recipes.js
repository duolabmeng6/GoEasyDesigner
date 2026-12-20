import {revision} from './changes.js'
import night from '../../examples/HelloWindow/night.plan.json' with {type: 'json'}
import {ROOT} from '../../window/src/model.js'

// These are local examples of the same reviewable protocol used by the agents.
export async function matchesNightExample(source) {
  return (
    source.design.controls.length === 6 &&
    source.design.window.text === '问候卡片' &&
    (await revision(source)) === night.base
  )
}

export async function samplePlan(source, kind, selected) {
  if (kind === 'night') return JSON.stringify(night)
  const {design, code} = source
  const used = new Set([design.window, ...design.controls].map(node => node.name))
  function unique(seed) {
    let name = seed
    for (let i = 2; used.has(name) || code.includes(name); i++) name = seed + i
    used.add(name)
    return name
  }
  const changes = []
  const base = await revision(source)
  const result = (title, append) => JSON.stringify({version: 1, base, title, changes, append})
  if (kind === 'greet') {
    const item = design.controls.find(node => node.id === selected)
    if (item?.type !== 'button' || item.events.click) throw new Error('请选择尚未绑定单击事件的按钮')
    const name = unique(item.name + '被单击')
    changes.push({op: 'set', name: item.name, events: {click: name}})
    return result(
      '为' + item.name + '添加问候事件',
      'export async function ' + name + "(事件) {\n  await 弹窗('祖国 你好')\n}\n"
    )
  }
  const win = design.window
  const bottom = design.controls.reduce(
    (y, node) => (node.parent === ROOT ? Math.max(y, node.y + node.height) : y),
    0
  )
  const width = Math.min(440, Math.max(324, win.width - 48))
  const frameWidth = Math.max(width + 32, win.width)
  const height = 136
  const top = bottom ? bottom + 20 : Math.round((win.height - height) / 2)
  const frameHeight = Math.max(win.height, top + height + 20)
  if (frameHeight > 4096) throw new Error('窗口底部没有足够空间，请使用一个空白窗口。')
  if (frameWidth !== win.width || frameHeight !== win.height)
    changes.push({op: 'set', name: win.name, props: {width: frameWidth, height: frameHeight}})
  const parent = unique(kind === 'counter' ? '计数区' : '问候区')
  changes.push({
    op: 'add',
    type: 'container',
    name: parent,
    props: {x: Math.round((frameWidth - width) / 2), y: top, width, height, radius: 18}
  })
  function add(type, name, props, events = {}) {
    changes.push({op: 'add', type, name, parent, props, events})
  }
  if (kind === 'counter') {
    const number = unique('次数'),
      label = unique('计数结果'),
      plus = unique('增加次数'),
      reset = unique('计数清零')
    add('label', unique('记录标题'), {
      x: 22,
      y: 20,
      width: width - 44,
      height: 26,
      text: '今日记录',
      weight: 600,
      size: 16
    })
    add('label', label, {
      x: 21,
      y: 58,
      width: width - 217,
      height: 54,
      text: '0 次',
      size: 30,
      color: '#0878EB',
      weight: 600
    })
    add(
      'button',
      unique('清零按钮'),
      {x: width - 190, y: 68, width: 66, height: 36, variant: 'secondary', text: '清零'},
      {click: reset}
    )
    add(
      'button',
      unique('计数按钮'),
      {x: width - 114, y: 68, width: 92, height: 36, icon: 'plus', text: '记一次'},
      {click: plus}
    )
    return result(
      '添加计数器和清零按钮',
      [
        'let ' + number + ' = 0',
        'export function ' + plus + '(事件) {',
        '  ' + number + ' += 1',
        '  组件.' + label + '.文本 = ' + number + " + ' 次'",
        '}',
        '',
        'export function ' + reset + '(事件) {',
        '  ' + number + ' = 0',
        '  组件.' + label + ".文本 = '0 次'",
        '}',
        ''
      ].join('\n')
    )
  }
  const input = unique('姓名输入'),
    send = unique('发送问好')
  add('label', unique('姓名标题'), {
    x: 22,
    y: 20,
    width: width - 44,
    text: '怎么称呼你？',
    weight: 600,
    size: 17
  })
  add(
    'input',
    input,
    {x: 22, y: 65, width: width - 150, height: 38, placeholder: '输入姓名，按回车发送'},
    {submit: send}
  )
  add(
    'button',
    unique('问好按钮'),
    {x: width - 118, y: 65, width: 96, height: 38, text: '问好', icon: 'send'},
    {click: send}
  )
  return result(
    '添加带输入检查的问候表单',
    [
      'export async function ' + send + '(事件) {',
      '  const 姓名 = 组件.' + input + '.文本.trim()',
      "  await 弹窗(姓名 ? '你好，' + 姓名 : '请输入姓名')",
      '}',
      ''
    ].join('\n')
  )
}
