import assert from 'node:assert/strict'
import {join} from 'node:path'
import {writeFile, readFile} from 'node:fs/promises'
import {revision} from '../src/assistant/changes.js'
import {createProject, openProject} from '../desktop/projects.cjs'
import {makeControl, newWindow} from '../window/src/model.js'
import {mac, mod, openDesign, run, sandbox, screenshot, stop} from './electron.mjs'
import {dataProject} from './data.mjs'

function largeDesign() {
  const design = newWindow('图层测试')
  Object.assign(design.window, {width: 2100, height: 1020})
  let code = ''
  for (let i = 0; i < 240; i++) {
    const name = '按钮' + (i + 1)
    const item = makeControl('button', name, 10 + (i % 15) * 134, 15 + Math.floor(i / 15) * 56)
    if (i === 0 || i === 239) {
      item.events.click = name + '被单击'
      code += 'export function ' + item.events.click + '() {}\n'
    }
    design.controls.push(item)
  }
  return {design, code}
}
async function scrollToEnd(list) {
  await list.evaluate(el => {
    el.scrollTop = el.scrollHeight
  })
}
async function checkReview(page, dir, model) {
  const plan = {
    version: 1,
    base: await revision(model),
    title: '统一按钮样式',
    changes: model.design.controls.map(({name}) => ({op: 'set', name, props: {variant: 'secondary'}}))
  }
  await writeFile(join(dir, 'designer.plan.json'), JSON.stringify(plan))
  await page.getByRole('button', {name: '审阅方案', exact: true}).click()
  const review = page.locator('dialog.review')
  const action = name => review.getByRole('button', {name, exact: true})
  const lookup = review.getByLabel('搜索改动')
  await lookup.waitFor()
  assert.ok((await review.locator('.review-list details').count()) < 100)
  assert.equal(await review.locator('.review-list dd').count(), 0)
  await action('下一页改动').click()
  await review.locator('summary', {hasText: '按钮31'}).waitFor()
  await action('上一页改动').click()
  await lookup.fill('不相关')
  await review.getByText('没有匹配的改动').waitFor()
  await lookup.press('Escape')
  assert.equal(await lookup.inputValue(), '')
  await lookup.fill('an240bdj')
  await lookup.dispatchEvent('keydown', {key: 'Enter', isComposing: true})
  assert.equal(await review.locator('details[open]').count(), 0)
  await lookup.press('Enter')
  const mark = review.locator('.review-outline')
  await mark.waitFor()
  await review.locator('details[open] dd del', {hasText: '主要'}).waitFor()
  await review.locator('details[open] dd span', {hasText: '标准'}).waitFor()
  const width = model.design.controls.at(-1).width
  const checkFocus = async () => {
    const box = await mark.boundingBox()
    const pane = await review.locator('.review-preview').boundingBox()
    assert.equal(box.width, width)
    assert.ok(
      box.x >= pane.x &&
        box.y >= pane.y &&
        box.x + box.width <= pane.x + pane.width &&
        box.y + box.height <= pane.y + pane.height
    )
  }
  await checkFocus()
  await action('修改前').click()
  await checkFocus()
  await action('适合窗口').click()
  assert.ok((await mark.boundingBox()).width < width)
  await action('原始大小').click()
  await checkFocus()
  await screenshot(page, 'review-search')
  await action('丢弃方案').click()
  await review.waitFor({state: 'detached'})
  await page.getByRole('button', {name: '关闭 AI 协作'}).click()
  assert.deepEqual(JSON.parse(await readFile(join(dir, 'design.json'), 'utf8')), model.design)
  assert.equal(await readFile(join(dir, 'event.js'), 'utf8'), model.code)
  assert.equal(await page.locator('.project-name .modified-dot').count(), 0)
  console.log('通过  批量改动分页与拼音搜索，原尺寸定位、前后对照、丢弃后保留设计和代码')
}
const test = await sandbox()
try {
  const {app, page} = await test.launch({binary: process.env.ED_DESIGNER})
  const show = async (name, model) => {
    const {dir} = await createProject(test.projects, name, model)
    await openDesign(app, page, join(dir, 'design.json'))
  }
  const controlsProject = largeDesign()
  await show('多控件', controlsProject)
  await checkReview(page, join(test.projects, '多控件'), controlsProject)
  await page.getByRole('button', {name: '图层', exact: true}).click()
  const list = page.locator('.layer-list')
  assert.ok((await list.locator('.layer-row').count()) < 100)
  await scrollToEnd(list)
  await list.getByText('按钮1', {exact: true}).click()
  const search = page.getByPlaceholder('搜索图层')
  await search.fill('anniu240')
  await list.getByText('按钮240', {exact: true}).click()
  assert.equal(await page.locator('[data-prop=name] input').inputValue(), '按钮240')
  await list.getByRole('button', {name: '隐藏图层'}).click()
  const node = page.locator('[data-name="按钮240"]')
  await page.locator('[data-name="按钮240"].is-ghost').waitFor()
  await search.clear()
  await list.getByText('主窗口', {exact: true}).click()
  await node.waitFor({state: 'detached'})
  await page.getByRole('button', {name: '撤销', exact: true}).click()
  await node.waitFor()
  assert.equal(await page.locator('.project-name .modified-dot').count(), 0)
  const canvas = page.getByTestId('canvas')
  const initialWidth = (await canvas.boundingBox()).width
  await page.locator('[data-mode=code]').click()
  await page.locator('.cm-editor').waitFor()
  const designSpace = page.locator('.design-space')
  assert.ok(
    await designSpace.evaluate(pane => {
      const button = pane.querySelector('.stage-column .canvas-bar button[aria-label="显示网格"]')
      button.focus()
      return pane.inert && !pane.contains(document.activeElement)
    })
  )
  const nav = page.locator('.code-nav .side-scroll')
  await scrollToEnd(nav)
  await nav.locator('[title="按钮240被单击"]').click()
  await page.locator('.cm-activeLine', {hasText: '按钮240被单击'}).waitFor()
  await page.locator('[data-mode=design]').click()
  await node.waitFor()
  assert.equal(await designSpace.evaluate(pane => pane.inert), false)
  console.log('通过  长图层与事件导航滚动、搜索、隐藏、撤销和定位末项')
  const box = await canvas.boundingBox()
  assert.equal(box.width, initialWidth)
  const scale = box.width / 2100
  const move = (x, y) => page.mouse.move(box.x + x * scale, box.y + y * scale)
  await move(4, 5)
  await page.mouse.down()
  await move(263, 60)
  await page.mouse.up()
  const outlines = canvas.locator('.group-outline path')
  assert.equal((await outlines.getAttribute('d')).match(/M/g).length, 2)
  const positions = () =>
    canvas.locator('.kit-node').evaluateAll(nodes => nodes.slice(0, 3).map(el => el.offsetLeft))
  const original = await positions()
  await move(38, 29)
  await page.mouse.down()
  await move(58, 29)
  await page.mouse.up()
  const moved = await positions()
  assert.ok(moved[0] > original[0])
  assert.equal(moved[1] - original[1], moved[0] - original[0])
  assert.equal(moved[2], original[2])
  await page.keyboard.press(mod + '+c')
  await page.keyboard.press(mod + '+v')
  await canvas.locator('[data-name=按钮242]').waitFor()
  assert.equal(await canvas.locator('.kit-node').count(), 242)
  const undo = page.getByRole('button', {name: '撤销', exact: true})
  await undo.click()
  await undo.click()
  assert.deepEqual(await positions(), original)
  assert.equal(await canvas.locator('.kit-node').count(), 240)
  assert.equal(await page.locator('.project-name .modified-dot').count(), 0)
  await move(38, 29)
  await page.mouse.down()
  await move(74, 29)
  await page.locator('.project-name .modified-dot').waitFor()
  await page.evaluate(() => window.dispatchEvent(new Event('blur')))
  await page.mouse.up()
  await undo.click()
  assert.deepEqual(await positions(), original)
  assert.equal(await page.locator('.project-name .modified-dot').count(), 0)
  console.log('通过  框选、多选描边、成组拖动、复制粘贴、窗口失焦和连续撤销')
  await move(4, 5)
  await page.mouse.down()
  await move(2070, 780)
  await page.mouse.up()
  assert.equal((await outlines.getAttribute('d')).match(/M/g).length, 210)
  const groupLeft = () =>
    canvas
      .locator('.kit-node')
      .evaluateAll(nodes => [nodes[0], nodes[209], nodes[210]].map(el => el.getBoundingClientRect().left))
  const before = await groupLeft()
  await move(38, 29)
  await page.mouse.down()
  await move(84, 29)
  const during = await groupLeft()
  assert.ok(during[0] > before[0])
  assert.ok(Math.abs(during[0] - before[0] - (during[1] - before[1])) < 0.1)
  assert.equal(during[2], before[2])
  const modified = page.locator('.project-name .modified-dot')
  await modified.waitFor()
  if (mac) {
    // Playwright key events reach Chromium directly. Cmd+S belongs to the native File menu.
    await app.evaluate(({Menu, BrowserWindow}) => {
      const file = Menu.getApplicationMenu().items.find(item => item.label === '文件')
      const save = file?.submenu.items.find(item => item.accelerator === 'Cmd+S')
      if (save?.label !== '保存' || !save.enabled) throw new Error('文件菜单缺少可用的保存命令')
      const win = BrowserWindow.getAllWindows()[0]
      save.click({triggeredByAccelerator: true, metaKey: true}, win, win.webContents)
    })
  } else {
    await page.keyboard.press(mod + '+s')
  }
  await modified.waitFor({state: 'detached'})
  const atSave = await groupLeft()
  assert.ok(atSave.every((x, i) => Math.abs(x - during[i]) < 0.1))
  await move(106, 29)
  await page.mouse.up()
  assert.ok((await groupLeft())[0] > atSave[0])
  const saved = await openProject(join(test.projects, '多控件'))
  const dx = saved.design.controls[0].x - 10
  assert.ok(Math.abs(dx * scale - (during[0] - before[0])) < 0.1)
  for (const [i, node] of saved.design.controls.entries())
    assert.equal(node.x, 10 + (i % 15) * 134 + (i < 210 ? dx : 0))
  await undo.click()
  assert.deepEqual(await groupLeft(), atSave)
  assert.equal(await modified.count(), 0)
  await undo.click()
  assert.deepEqual(await groupLeft(), before)
  await page.getByRole('button', {name: '重做', exact: true}).click()
  assert.deepEqual(await groupLeft(), atSave)
  assert.equal(await modified.count(), 0)
  console.log('通过  成组移动 210 个控件时保存，核对磁盘位置、未选控件和撤销重做')
  const model = dataProject(10000)
  model.code += `
export function 更新行(事件) {
  选择行(事件)
  组件.表格1.选中项[2] = '已到达'
}
`
  model.design.controls[0].events.select = '更新行'
  await show('万行数据', model)
  const tableNode = canvas.locator('[data-name=表格1]')
  await tableNode.click()
  assert.equal(await page.locator('[data-prop=rows] textarea').count(), 0)
  const choice = page.locator('[data-prop=value] .list-toggle')
  await choice.click()
  const find = page.getByPlaceholder('按序号或内容查找')
  assert.ok((await page.locator('.list-choices button').count()) < 100)
  await find.fill('10000')
  await find.press('Enter')
  assert.match(await choice.innerText(), /行10000/)
  await undo.click()
  await canvas.locator('[data-name=树形框1]').click()
  await choice.click()
  await find.fill('节点9876')
  await page.locator('.list-choices button').filter({hasText: '节点9876'}).click()
  assert.match(await choice.innerText(), /节点9876/)
  await undo.click()
  await tableNode.click()
  await page.locator('[data-prop=rows] button').click()
  assert.equal((await page.locator('[data-prop=rows] textarea').inputValue()).split('\n').length, 10000)
  assert.equal(await page.locator('.project-name .modified-dot').count(), 0)
  console.log('通过  万行属性按序号与内容选择、撤销和完整数据编辑')
  const child = await run(app, page)
  const table = child.locator('[data-name=表格1] .kit-data')
  const tree = child.getByRole('tree')
  assert.ok((await table.locator('tbody tr').count()) < 100)
  assert.ok((await tree.getByRole('treeitem').count()) < 100)
  const result = child.locator('[data-name=结果]')
  await scrollToEnd(table)
  const last = table.getByText('行10000', {exact: true})
  await last.click()
  await result.getByText('行10000', {exact: true}).waitFor()
  await table.getByText('已到达', {exact: true}).waitFor()
  assert.equal(await table.locator('tr[aria-selected=true]').getAttribute('aria-rowindex'), '10001')
  await tree.getByRole('button', {name: '折叠'}).first().click()
  await tree.getByText('目录51', {exact: true}).click()
  await result.getByText('目录51', {exact: true}).waitFor()
  await scrollToEnd(tree)
  const tail = tree.getByText('节点10000', {exact: true})
  await tail.waitFor()
  await tail.press('Enter')
  await result.getByText('节点10000', {exact: true}).waitFor()
  assert.equal(await tail.getAttribute('aria-selected'), 'true')
  await table.evaluate(el => {
    el.scrollTop = 0
  })
  await table.getByText('行1', {exact: true}).waitFor()
  await scrollToEnd(table)
  await last.waitFor()
  await table.getByText('已到达', {exact: true}).waitFor()
  assert.equal(await table.locator('tr[aria-selected=true]').count(), 1)
  const note = '这是一条需要悬停才能完整查看的长备注'
  await child.evaluate(async note => {
    const {组件} = await import('./api.js')
    const grid = 组件.表格1
    grid.值 = -1
    grid.数据 = [[note, '上海', '新结果'], ...grid.数据.slice(0, 2500)]
  }, note)
  const first = table.getByText(note, {exact: true})
  await first.waitFor()
  assert.equal(await first.getAttribute('title'), note)
  assert.equal(await table.evaluate(el => el.scrollTop), 0)
  await stop(page, child)
  assert.deepEqual(test.errors, [])
  await app.close()
  console.log('通过  万行表格与树的滚动、折叠、尾行选中、键盘与中文事件')
} finally {
  await test.cleanup()
}
