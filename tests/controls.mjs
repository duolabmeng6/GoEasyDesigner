import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'
import {configureProjects, run, sandbox, stop, until, screenshot} from './electron.mjs'
import {controls, ROOT} from '../window/src/model.js'

const test = await sandbox()

try {
  const {app, page} = await test.launch({binary: process.env.ED_DESIGNER})
  const project = '旅行清单'
  await configureProjects(page, project, 'gallery')
  const saved = await readFile(join(test.projects, project, 'design.json'), 'utf8')
  const design = JSON.parse(saved)
  assert.deepEqual(
    new Set(design.controls.map(item => item.type)),
    new Set(Object.keys(controls).filter(name => name !== ROOT))
  )

  // Preview may update local widget state, but must not execute project code or modify the design.
  await page.locator('[data-mode=preview]').click()
  const preview = page.getByTestId('canvas')
  await preview.getByRole('treeitem', {name: '苏州'}).click()
  assert.equal(await preview.locator('tbody tr').count(), 5)
  await preview.getByRole('textbox', {name: '地点'}).fill('临时预览')
  await preview.getByRole('tab', {name: '偏好设置'}).click()
  await preview.getByRole('radio', {name: '公共交通'}).check()
  await page.keyboard.press('Escape')
  await page.locator('.kit-editing').waitFor()
  assert.equal(await preview.locator('[data-name="地点"] input').inputValue(), '西湖')
  assert.equal(await page.locator('.modified-dot').count(), 0)
  console.log('通过  全部控件可载入，交互预览隔离设计和项目代码')

  const child = await run(app, page)
  const node = name => child.locator('[data-name="' + name + '"]')
  const tree = child.getByRole('tree')
  const rows = child.locator('tbody tr')
  const text = (name, value) => node(name).getByText(value, {exact: true}).waitFor()
  await text('完成情况', '已打卡 2 / 5')
  await screenshot(child, 'gallery')
  assert.equal(await child.getByRole('progressbar').getAttribute('aria-valuenow'), '40')
  await tree.getByRole('button', {name: '折叠'}).first().click()
  assert.equal(await tree.getByRole('treeitem', {name: '苏州'}).count(), 0)
  await tree.getByRole('button', {name: '展开'}).click()
  await tree.getByRole('treeitem', {name: '苏州'}).click()
  await text('副标题', '苏州 · 三日行程')
  assert.equal(await rows.count(), 2)
  assert.equal(
    await app.evaluate(({BrowserWindow}) =>
      BrowserWindow.getAllWindows().some(win => win.getTitle() === '旅行清单 · 苏州')
    ),
    true
  )
  await rows.nth(1).click()
  assert.equal(await node('地点').locator('input').inputValue(), '拙政园')
  await node('状态筛选').getByRole('button', {name: '已打卡'}).click()
  assert.equal(await rows.count(), 1)
  assert.match(await rows.first().innerText(), /平江路/)
  await node('状态筛选').getByRole('button', {name: '全部'}).click()
  console.log('通过  树的折叠与选择、中文窗口标题、分段筛选、表格选中与详情同步')

  await child.getByRole('toolbar').getByRole('button', {name: '新增'}).click()
  await node('地点').locator('input').fill('虎丘')
  await child.getByRole('combobox').selectOption({label: '第三天'})
  await node('备注').locator('textarea').fill('石阶\n和古塔')
  await node('打卡').locator('input').check()
  await node('保存').locator('button').click()
  await text('状态栏', '已更新 · 虎丘')
  assert.equal(await rows.count(), 3)
  await rows.first().click()
  await rows.last().click()
  assert.equal(await node('备注').locator('textarea').inputValue(), '石阶\n和古塔')
  assert.equal(await child.getByRole('combobox').inputValue(), '2')
  await text('完成情况', '已打卡 2 / 3')
  await node('更多操作').getByRole('button').click()
  await child.getByRole('menuitem', {name: '复制行程'}).click()
  assert.equal(await rows.count(), 4)
  await node('更多操作').getByRole('button').click()
  await child.getByRole('menuitem', {name: '移除行程'}).click()
  await until(async () => (await rows.count()) === 3, '确认移除行程')
  const question = await app.evaluate(() => globalThis.recordedDialogs[0])
  assert.equal(question.type, 'question')
  assert.match(question.message, /虎丘 副本/)
  assert.deepEqual(question.buttons, ['确定', '取消'])
  console.log('通过  工具栏新增、输入框、下拉框、多行文本、复选框、菜单、确认框和进度条')

  await child.getByRole('switch').click()
  await text('提醒说明', '已关闭提醒')
  assert.equal(await child.getByRole('slider').isDisabled(), true)
  await child.getByRole('switch').click()
  await child.getByRole('slider').press('ArrowRight')
  await text('提醒说明', '提前 35 分钟')
  await child.getByRole('tab', {name: '偏好设置'}).click()
  assert.equal(await node('地点').count(), 0)
  await child.getByRole('radio', {name: '公共交通'}).check()
  assert.equal(await child.getByRole('radio', {name: '步行'}).isChecked(), false)
  await text('状态栏', '出行方式 · 公共交通')
  await child.getByRole('checkbox', {name: '显示封面插图'}).uncheck()
  assert.equal(await node('风景').count(), 0)
  await child.getByRole('checkbox', {name: '显示封面插图'}).check()
  assert.equal(await node('风景').count(), 1)
  assert.equal(await child.getByRole('alert').count(), 0)
  await stop(page, child)
  assert.equal(await readFile(join(test.projects, project, 'design.json'), 'utf8'), saved)
  assert.deepEqual(test.errors, [])
  console.log('通过  容器、开关与滑块、选项卡、单选互斥、插图可见性、运行不回写设计')
  await app.close()
} finally {
  await test.cleanup()
}
