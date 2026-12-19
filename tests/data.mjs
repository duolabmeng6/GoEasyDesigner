import assert from 'node:assert/strict'
import electron from 'electron'
import {join} from 'node:path'
import {makeControl, newWindow} from '../window/src/model.js'
import {openDesign, sandbox} from './electron.mjs'

export function dataProject(count) {
  const design = newWindow('数据窗口')
  Object.assign(design.window, {width: 960, height: 600})
  const table = makeControl('table', '表格1', 12, 12)
  Object.assign(table, {
    width: 600,
    height: 530,
    columns: ['名称', '城市', '状态'],
    rows: Array.from({length: count}, (_, i) => ['行' + (i + 1), i % 2 ? '杭州' : '西安', '待出发']),
    events: {select: '选择行'}
  })
  const tree = makeControl('tree', '树形框1', 632, 12)
  Object.assign(tree, {
    width: 315,
    height: 530,
    items: Array.from({length: count}, (_, i) => (i % 50 ? '  节点' : '目录') + (i + 1)),
    events: {select: '选择节点'}
  })
  design.controls.push(table, tree, makeControl('label', '结果', 20, 552))
  design.controls.forEach((item, index) => {
    item.id = '00000000-0000-4000-a000-00000000000' + (index + 1)
  })
  const code = `import {组件} from './api.js'
export function 选择行(事件) { 组件.结果.文本=事件.值[0] }
export function 选择节点(事件) { 组件.结果.文本=事件.值.trim() }
`
  return {design, code}
}

async function selectRows() {
  const times = {tableSelect: [], treeSelect: []}
  const output = document.querySelector('[data-name="结果"]')
  for (const [name, selector] of [
    ['tableSelect', 'tbody tr[tabindex]'],
    ['treeSelect', '[role=treeitem]']
  ]) {
    const rows = document.querySelectorAll(selector)
    for (let i = 1; i <= 6; i++) {
      const row = rows[i]
      const expected =
        row.firstElementChild.tagName === 'TD' ? row.firstElementChild.textContent : row.textContent.trim()
      const start = performance.now()
      row.click()
      await Promise.resolve()
      await Promise.resolve()
      void document.body.offsetHeight
      times[name].push(performance.now() - start)
      if (row.getAttribute('aria-selected') !== 'true' || output.textContent.trim() !== expected) {
        throw Error('数据行或事件结果不符 ' + expected)
      }
    }
  }
  return times
}

// Alternate between controls in the designer. The active property pane must
// update and refer to the clicked control before the next selection.
async function inspectRows(rounds) {
  const timings = {tableInspector: [], treeInspector: [], labelInspector: []}
  for (let round = 0; round < rounds; round++) {
    for (const kind of ['table', 'tree', 'label']) {
      const node = document.querySelector('[data-kind="' + kind + '"]')
      const box = node.getBoundingClientRect()
      const start = performance.now()
      for (const type of ['pointerdown', 'pointerup']) {
        node.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            cancelable: true,
            pointerId: 1,
            button: 0,
            clientX: box.x + 10,
            clientY: box.y + 10
          })
        )
      }
      await Promise.resolve()
      await Promise.resolve()
      void document.body.offsetHeight
      timings[kind + 'Inspector'].push(performance.now() - start)
      if (document.querySelector('[data-prop=name] input').value !== node.dataset.name)
        throw Error('属性面板没有选中' + node.dataset.name)
      await new Promise(r => requestAnimationFrame(r))
    }
  }
  return timings
}

export async function measureData(createProject, count, rounds, record) {
  const test = await sandbox()
  try {
    const {dir} = await createProject(test.projects, '数据窗口', dataProject(count))
    const results = {dataStart: [], tableSelect: [], treeSelect: []}
    for (let round = 0; round < rounds; round++) {
      const start = performance.now()
      const {app, page} = await test.launch({binary: electron, args: [dir]})
      await page.locator('[role=treeitem]').first().waitFor({timeout: 45000})
      results.dataStart.push(performance.now() - start)
      const {tableSelect, treeSelect} = await page.evaluate(selectRows)
      results.tableSelect.push(...tableSelect)
      results.treeSelect.push(...treeSelect)
      await app.close()
    }
    for (const [key, times] of Object.entries(results)) record(count, key, times)
    const {app, page} = await test.launch()
    await page.getByTestId('open').waitFor()
    await openDesign(app, page, join(dir, 'design.json'))
    const inspected = await page.evaluate(inspectRows, rounds)
    for (const [key, times] of Object.entries(inspected)) record(count, key, times)
    await app.close()
    assert.deepEqual(test.errors, [])
  } finally {
    await test.cleanup()
  }
}
