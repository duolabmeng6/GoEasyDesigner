// Run the same harness against two production builds by changing the working directory.
// The fixtures are deliberately identical, including IDs, event code, order and frame sizes.
import assert from 'node:assert/strict'
import {readFile, writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {cpus, platform, arch} from 'node:os'
import {pathToFileURL} from 'node:url'
import {parseArgs} from 'node:util'
import {createRequire} from 'node:module'
import {makeControl, newWindow, validateDesign} from '../window/src/model.js'
import {sandbox} from './electron.mjs'
import {measureData} from './data.mjs'

process.env.NODE_ENV = 'production'
const {reactive} = await import('vue')
const {values} = parseArgs({
  options: {
    sizes: {type: 'string', default: '20,500,2000'},
    rounds: {type: 'string', default: '3'},
    output: {type: 'string'},
    core: {type: 'boolean'},
    desktop: {type: 'boolean'},
    data: {type: 'boolean'},
    rows: {type: 'string', default: '10000'}
  }
})
const sizes = values.data ? [] : [...new Set(values.sizes.split(',').map(Number))]
const rows = Number(values.rows)
assert.ok(Number.isInteger(rows) && rows >= 20 && rows <= 50000)
assert.ok([values.core, values.desktop, values.data].filter(Boolean).length <= 1)
const rounds = Number(values.rounds)
assert.ok(sizes.every(n => Number.isInteger(n) && n >= 20 && n <= 2000))
assert.ok(Number.isInteger(rounds) && rounds >= 1)
const load = name => import(pathToFileURL(join(process.cwd(), name)))
const {createProject} = await load('desktop/projects.cjs')
const {suggestions, ensureHandler} = await load('src/core/events.js')
const {collect, paste} = await load('src/core/editing.js')

function sample(count) {
  const design = newWindow('编辑器性能测试')
  const columns = Math.min(40, Math.ceil(Math.sqrt(count)))
  Object.assign(design.window, {
    width: Math.max(600, columns * 100 + 16),
    height: Math.max(420, Math.ceil(count / columns) * 48 + 16)
  })
  let code = "import {弹窗} from './api.js'\n"
  for (let i = 0; i < count; i++) {
    const name = '按钮' + (i + 1)
    const item = makeControl('button', name, 16 + (i % columns) * 100, 16 + Math.floor(i / columns) * 48)
    item.id = '00000000-0000-4000-a000-' + String(i + 1).padStart(12, '0')
    item.text = name
    item.width = 80
    if (i % 4 === 0) {
      item.events.click = name + '被单击'
      code += '\nexport async function ' + item.events.click + "(事件) {\n  await 弹窗('祖国 你好')\n}\n"
    }
    design.controls.push(item)
  }
  return {design: validateDesign(design), code}
}

const results = []
function record(count, name, measurements) {
  const sorted = [...measurements].sort((a, b) => a - b)
  const percentile = p => sorted[Math.ceil(sorted.length * p) - 1]
  const row = {count, name, n: sorted.length, p50: percentile(0.5), p95: percentile(0.95), ms: measurements}
  results.push(row)
  console.log(count, name, row.p50.toFixed(3), row.p95.toFixed(3), 'ms (' + row.n + ')')
}

function measureCore(count, model) {
  const firstQueries = []
  const firstLocations = []
  const queries = ['t', 'tc', 'tan', 'tanchuang', 'an1', 'anniu1', 'an12', 'zj', 'qrk', 'shuchu']
  const completions = [],
    locate = [],
    copies = [],
    pastes = []
  const size = Math.min(count, 1000)
  const testPaste = !results.some(result => result.name === 'pasteAll' && result.count === size)
  for (let r = 0; r < rounds; r++) {
    const design = reactive(structuredClone(model.design))
    const code = '// 版本 ' + r + '\n' + model.code
    const cold = performance.now()
    const first = suggestions(design, 'await ', 'tc')
    firstQueries.push(performance.now() - cold)
    assert.equal(first[0].label, '弹窗')
    const handlers = design.controls.filter(i => i.events.click)
    const parse = performance.now()
    const initial = ensureHandler(code, handlers[0], 'click')
    firstLocations.push(performance.now() - parse)
    assert.equal(initial.name, handlers[0].events.click)
    for (const [idx, q] of queries.entries()) {
      let start = performance.now()
      const choices = suggestions(design, '', q)
      completions.push(performance.now() - start)
      assert.ok(choices.length)
      const item = handlers[(idx * 7 + r) % handlers.length]
      start = performance.now()
      const handler = ensureHandler(code, item, 'click')
      locate.push(performance.now() - start)
      assert.equal(
        handler.code.slice(handler.offset, handler.offset + handler.name.length),
        item.events.click
      )
    }
    if (!testPaste) continue
    const target = reactive(sample(size).design)
    const ids = target.controls.map(i => i.id)
    let start = performance.now()
    const nodes = collect(target, ids)
    copies.push(performance.now() - start)
    assert.equal(nodes.length, size)
    start = performance.now()
    const added = paste(target, nodes)
    pastes.push(performance.now() - start)
    assert.equal(added.length, size)
    assert.equal(target.controls.length, size * 2)
    validateDesign(target)
  }
  record(count, 'completionFirst', firstQueries)
  record(count, 'findEventFirst', firstLocations)
  record(count, 'completion', completions)
  record(count, 'findEvent', locate)
  if (!testPaste) return
  record(size, 'copyAll', copies)
  record(size, 'pasteAll', pastes)
}

// Measure in the renderer. Each timed action includes Vue's queued DOM update and a
// forced layout read, excluding Playwright transport and the next display refresh.
async function interact({count, file}) {
  const query = selector => document.querySelector(selector)
  const required = (condition, message) => {
    if (!condition) throw new Error(message)
  }
  const timings = {}
  const clock = () => performance.now()
  const finish = async (name, start) => {
    await Promise.resolve()
    await Promise.resolve()
    void document.body.offsetHeight
    ;(timings[name] ??= []).push(clock() - start)
  }
  function waitFor(test) {
    if (test()) return Promise.resolve()
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => {
        observer.disconnect()
        reject(Error('等待操作超时 ' + test))
      }, 30000)
      const observer = new MutationObserver(() => {
        if (test()) {
          clearTimeout(timeout)
          observer.disconnect()
          resolve()
        }
      })
      observer.observe(document.body, {subtree: true, attributes: true, childList: true})
    })
  }
  function input(el, text) {
    el.value = text
    el.dispatchEvent(new InputEvent('input', {bubbles: true, data: text}))
  }
  const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
  const open = query('[data-testid=open]')
  const flowStart = clock()
  let start = flowStart
  open.click()
  await waitFor(() => query('.project-name').title === file && !open.disabled)
  await finish('open', start)
  await frame()
  await frame()
  const canvas = query('[data-testid=canvas]')
  const board = query('.kit-surface')
  const nodes = board.querySelectorAll('.kit-node')
  required(nodes.length === count, '打开项目控件数量不一致')
  const bounds = canvas.getBoundingClientRect()
  const scale = bounds.width / canvas.offsetWidth
  function pointer(element, event, x, y) {
    element.dispatchEvent(
      new PointerEvent(event, {
        bubbles: true,
        cancelable: true,
        pointerId: 1,
        button: 0,
        clientX: bounds.left + x * scale,
        clientY: bounds.top + y * scale
      })
    )
  }
  const point = el => [el.offsetLeft + 20, el.offsetTop + 11]
  const panel = query('.left-panel .side-tabs').querySelectorAll('button')
  start = clock()
  panel[1].click()
  await finish('layers', start)
  required(query('.layer-name')?.textContent.trim() === '主窗口', '图层没有显示窗口')
  const filter = query('.left-panel input')
  start = clock()
  input(filter, 'anniu')
  await finish('layerSearchBroad', start)
  required(query('.layer-name')?.textContent.trim() === '按钮' + count, '图层顺序有误')
  for (let i = 0; i < 5; i++) {
    start = clock()
    input(filter, (i % 2 ? 'an' : 'anniu') + (count - i))
    await finish('layerSearch', start)
    required(query('.layer-name')?.textContent.trim() === '按钮' + (count - i), '图层搜索结果有误')
  }
  panel[0].click()
  await frame()
  for (let i = 0; i < 6; i++) {
    const node = nodes[count - 1 - i]
    const pt = point(node)
    start = clock()
    pointer(node, 'pointerdown', ...pt)
    pointer(window, 'pointerup', ...pt)
    await finish('select', start)
    required(query('[data-prop=name] input').value === node.dataset.name, '没有选中控件')
  }
  const last = nodes[count - 6]
  const [x, y] = point(last)
  const origX = last.offsetLeft
  pointer(last, 'pointerdown', x, y)
  const direction = origX > canvas.offsetWidth / 2 ? -1 : 1
  let previous = origX
  for (let i = 1; i <= 12; i++) {
    const dx = direction * 50 * Math.abs(((i + 5) % 10) - 5)
    start = clock()
    pointer(window, 'pointermove', x + dx, y)
    await finish('dragMove', start)
    required(last.offsetLeft !== previous && query('.frame-hint'), '拖动没有更新画布')
    previous = last.offsetLeft
  }
  start = clock()
  pointer(window, 'pointerup', x + direction * 100, y)
  await finish('dragEnd', start)
  required(last.offsetLeft !== origX, '拖动没有改变位置')
  const field = query('[data-prop=text] input')
  for (let i = 0; i < 8; i++) {
    start = clock()
    input(field, '发送问候' + i)
    await finish('textEdit', start)
    required(last.textContent.includes('发送问候' + i), '属性没有显示在画布上')
  }
  const save = query('[data-testid=save]')
  required(query('.project-name .modified-dot'), '未标记改动')
  start = clock()
  save.click()
  await waitFor(() => !query('.project-name .modified-dot') && !save.disabled)
  await finish('save', start)
  await frame()
  pointer(board, 'pointerdown', 2, 2)
  start = clock()
  pointer(window, 'pointermove', canvas.offsetWidth - 1, canvas.offsetHeight - 1)
  await finish('marquee', start)
  pointer(window, 'pointerup', canvas.offsetWidth - 1, canvas.offsetHeight - 1)
  required(query('.canvas-bar').textContent.includes('已选择 ' + count + ' 项'), '框选数量不符')
  await frame()
  start = clock()
  const copied = !board.dispatchEvent(
    new KeyboardEvent('keydown', {key: 'c', ctrlKey: true, bubbles: true, cancelable: true})
  )
  await finish('copySelection', start)
  required(copied, '未响应复制快捷键')
  pointer(board, 'pointerdown', 2, 2)
  pointer(window, 'pointerup', 2, 2)
  await frame()
  start = clock()
  query('[data-mode=code]').click()
  await waitFor(() => query('.cm-editor') && query('.nav-node'))
  await finish('codeMode', start)
  await frame()
  const nav = [...document.querySelectorAll('.nav-event')]
  required(nav.length > 2, '事件列表缺失')
  for (const event of nav.slice(0, 3)) {
    start = clock()
    event.click()
    await waitFor(() => query('.cm-activeLine')?.textContent.includes(event.title))
    await finish('eventClick', start)
  }
  start = clock()
  query('[data-mode=design]').click()
  await finish('returnToDesign', start)
  required(query('.kit-node')?.offsetWidth > 0, '没有回到设计模式')
  await frame()
  timings.workflow = [clock() - flowStart]
  return timings
}

async function measureDesktop(count, model) {
  const test = await sandbox()
  try {
    const {app, page} = await test.launch()
    await page.getByTestId('open').waitFor()
    const collected = {}
    for (let round = 0; round < rounds; round++) {
      const {dir} = await createProject(test.projects, '测量' + count + '-' + round, model)
      const file = join(dir, 'design.json')
      await app.evaluate((_electron, path) => {
        globalThis.chosenFile = path
      }, file)
      const data = await page.evaluate(interact, {count, file: dir})
      const saved = JSON.parse(await readFile(file, 'utf8'))
      assert.equal(saved.controls[count - 6].text, '发送问候7')
      validateDesign(saved)
      for (const [name, times] of Object.entries(data)) (collected[name] ??= []).push(...times)
    }
    for (const [name, times] of Object.entries(collected)) record(count, name, times)
    assert.deepEqual(test.errors, [])
    await app.close()
  } finally {
    await test.cleanup()
  }
}

const require = createRequire(import.meta.url)
const info = {
  node: process.version,
  electron: require('electron/package.json').version,
  vue: require('vue/package.json').version,
  os: platform(),
  arch: arch(),
  cpu: cpus()[0].model,
  rounds,
  sizes,
  rows
}
console.log('环境', info)
for (const count of sizes) {
  const model = sample(count)
  if (!values.desktop) measureCore(count, model)
  if (!values.core) await measureDesktop(count, model)
}
if (!values.core && !values.desktop) await measureData(createProject, rows, rounds, record)
if (values.output) await writeFile(values.output, JSON.stringify({info, results}, null, 2) + '\n')
