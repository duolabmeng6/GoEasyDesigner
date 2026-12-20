import test from 'node:test'
import assert from 'node:assert/strict'
import {
  ensureHandler,
  fullPinyin,
  functionsIn,
  initials,
  missingHandlers,
  parseCode,
  suggestions
} from '../src/core/events.js'
import {controls, newWindow, makeControl, ROOT} from '../window/src/model.js'
import * as api from '../window/api.js'
import {initialData} from '../desktop/projects.cjs'

test('内置模板只绑定存在的 JavaScript 导出函数', async () => {
  for (const kind of ['blank', 'hello', 'gallery', 'ledger']) {
    const {design, code} = await initialData(kind)
    assert.deepEqual(missingHandlers(design, code), [])
  }
})

test('补全中的中文接口和每种控件的属性与实际运行窗口一致', () => {
  const design = newWindow()
  const globals = suggestions(design, '').map(option => option.label)
  const publicNames = Object.keys(api).filter(name => name !== '连接窗口')
  assert.deepEqual(globals.sort(), [...publicNames, '事件'].sort(), '请同步中文 API 与全局补全')
  for (const type of Object.keys(controls)) {
    if (type !== ROOT) design.controls.push(makeControl(type, type, 0, 0))
  }
  api.连接窗口(design)
  const windowProperties = suggestions(design, '窗口.').map(option => option.label)
  assert.deepEqual(
    windowProperties.sort(),
    Object.getOwnPropertyNames(api.窗口).sort(),
    '请同步窗口属性和补全'
  )
  for (const item of design.controls) {
    const offered = suggestions(design, '组件.' + item.name + '.').map(option => option.apply)
    const actual = Object.getOwnPropertyNames(api.组件[item.name]).filter(
      key => key !== '名称' && (key !== '选中项' || item.items || item.rows)
    )
    assert.deepEqual(offered.sort(), actual.sort(), '请同步 ' + item.type + ' 的中文属性和补全')
  }
})

test('逐个生成所有控件的中文事件，重复双击不会重写手写代码', () => {
  let code = '// 保留\n'
  for (const [key, spec] of Object.entries(controls)) {
    const item = key === 'window' ? newWindow().window : makeControl(key, spec.label + '1', 0, 0)
    for (const event of spec.events) {
      const created = ensureHandler(code, item, event)
      assert.ok(created.code.startsWith(code))
      assert.equal(created.code[created.offset], '\n')
      code = created.code.slice(0, created.offset) + "输出('已调用')" + created.code.slice(created.offset)
      item.events[event] = created.name
      const existing = ensureHandler(code, item, event)
      assert.equal(existing.code, code)
      assert.equal(code.slice(existing.offset, existing.offset + existing.name.length), created.name)
    }
  }
  assert.doesNotThrow(() => parseCode(code))
})

test('忽略注释和字符串中的假定义，保留 CRLF，光标使用编辑器位置', () => {
  const item = makeControl('button', '按钮1', 0, 0)
  const seed = "// export function 按钮1被单击() {}\r\nconst 提示 = '按钮1被单击'\r\n"
  const result = ensureHandler(seed, item, 'click')
  assert.ok(result.code.startsWith(seed))
  assert.equal(result.code.replaceAll('\r\n', '').includes('\n'), false)
  const editorText = result.code.replaceAll('\r\n', '\n')
  assert.equal(editorText.slice(result.offset - 3, result.offset + 2), '\n  \n}')
  const again = ensureHandler(result.code, item, 'click')
  assert.equal(editorText.slice(again.offset, again.offset + result.name.length), result.name)
})

test('可定位已有箭头函数与别名导出，对非函数和未导出定义提示冲突', () => {
  const doc = newWindow()
  const item = makeControl('button', '按钮1', 10, 10)
  doc.controls.push(item)
  item.events.click = '发送'
  const code = 'const 内部 = () => 1\nexport {内部 as 发送}\nexport const 结果 = 1'
  assert.equal(ensureHandler(code, item, 'click').code, code)
  assert.equal(functionsIn(code).get('内部').exported, false)
  assert.deepEqual(missingHandlers(doc, code), [])
  assert.equal(functionsIn(code).get('结果').exported, false)
  assert.deepEqual(missingHandlers(doc, '// 发送'), ['发送'])
  assert.throws(() => ensureHandler('const 发送 = 1', item, 'click'), /同名定义/)
  assert.throws(() => ensureHandler('function 发送() {}', item, 'click'), /导出/)
  assert.throws(() => ensureHandler('export const 发送 = {', item, 'click'), SyntaxError)
})

test('中文、拼音首字母和全拼支持 API、控件、属性和事件补全', () => {
  const doc = newWindow()
  doc.controls.push(makeControl('button', '按钮1', 0, 0))
  doc.controls[0].events.click = '单击按钮'
  assert.equal(initials('按钮1'), 'an1')
  assert.equal(fullPinyin('弹窗'), 'tanchuang')
  const apply = (before, query) => suggestions(doc, before, query).map(item => item.apply)
  for (const query of ['弹', 'TC', 'tanchuang'])
    assert.ok(apply('await ', query).includes("弹窗('祖国 你好')"))
  assert.deepEqual(apply('组件.', 'an1'), ['按钮1'])
  assert.deepEqual(apply('组件.按钮1.', 'wb'), ['文本'])
  assert.deepEqual(apply('组件.按钮1.', '选中'), [])
  assert.deepEqual(apply('窗口.', 'bt'), ['标题'])
  assert.deepEqual(apply('await 窗口.', 'dqsj'), ['读取数据()'])
  assert.deepEqual(apply('await 窗口.', 'bcsj'), ['保存数据(数据)'])
  assert.deepEqual(apply('await 窗口.', 'dcbg'), ["导出表格(行数组, '明细')"])
  assert.deepEqual(apply('事件.', 'lx'), ['类型'])
  assert.deepEqual(apply('', 'anniu'), ['组件.按钮1'])
  assert.deepEqual(apply('', 'djan'), ['单击按钮'])
})
