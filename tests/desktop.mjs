import assert from 'node:assert/strict'
import {readFile, writeFile, readdir, rename} from 'node:fs/promises'
import {join, basename} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {
  sandbox,
  until,
  configureProjects,
  drag,
  openDesign,
  run,
  stop,
  checkPopup,
  executable,
  checkStandalone,
  screenshot
} from './electron.mjs'

const test = await sandbox()
const name = '我的问候'
const project = join(test.projects, name)
const eventFile = join(project, 'event.js')
const designFile = join(project, 'design.json')
const readCode = () => readFile(eventFile, 'utf8')
const readDesign = async () => JSON.parse(await readFile(designFile, 'utf8'))
const binary = process.env.ED_DESIGNER

try {
  const {app, page} = await test.launch({binary})
  await page.getByTestId('new').waitFor()
  assert.equal(await app.evaluate(({app}) => app.isPackaged), Boolean(binary))
  assert.equal(await page.locator('[data-tool]').count(), 18)
  assert.equal(await page.locator('[data-name="发送按钮"]').innerText(), '发送问候')
  for (const theme of ['dark', 'light']) {
    await page.getByRole('button', {name: '外观与布局'}).click()
    await page.locator('[data-appearance=' + theme + ']').click()
    await page.waitForFunction(
      isDark => matchMedia('(prefers-color-scheme: dark)').matches === isDark,
      theme === 'dark'
    )
    await screenshot(page, 'studio-' + theme)
  }
  await configureProjects(page, name)
  assert.equal((await readDesign()).controls.length, 0)
  console.log('通过  浅色与深色、空白模板、新建中文目录')

  const canvas = page.getByTestId('canvas')
  const button = canvas.locator('[data-name="按钮1"]')
  await drag(page, page.locator('[data-tool=button]'), canvas, 300, 190)
  await button.waitFor()
  const caption = page.locator('[data-prop=text] input')
  await caption.focus()
  for (const ime of [{isComposing: true}, {keyCode: 229}]) {
    await caption.dispatchEvent('keydown', {key: 'Enter', ...ime})
    assert.ok(await caption.evaluate(el => el === document.activeElement))
  }
  await caption.fill('点我问好')
  await caption.press('Enter')
  assert.ok(await caption.evaluate(el => el !== document.activeElement))
  await page.locator('[data-prop=icon] select').selectOption('heart')
  await page.locator('[data-prop=width] input').fill('132')
  await page.locator('[data-prop=width] input').press('Enter')
  assert.equal(await button.innerText(), '点我问好')
  assert.equal(await button.evaluate(e => e.offsetWidth), 132)
  await page.getByRole('button', {name: '水平居中', exact: true}).click()
  await page.getByRole('button', {name: '垂直居中', exact: true}).click()
  assert.deepEqual(await button.evaluate(el => [el.offsetLeft, el.offsetTop]), [234, 194])
  await page.getByRole('button', {name: '撤销', exact: true}).click()
  assert.notEqual(await button.evaluate(el => el.offsetTop), 194)
  await page.getByRole('button', {name: '重做', exact: true}).click()
  assert.equal(await button.evaluate(el => el.offsetTop), 194)
  console.log('通过  从控件库拖入按钮、修改文字和尺寸、居中、撤销和重做')

  await button.dblclick()
  const editor = page.locator('.cm-content')
  await page.locator('.cm-focused').waitFor()
  assert.match(await editor.innerText(), /export async function 按钮1被单击\(事件\)/)
  await page.keyboard.type('await tc', {delay: 35})
  await page.locator('.cm-completionLabel', {hasText: '弹窗'}).waitFor()
  await screenshot(page, 'completion')
  // CodeMirror has a short activation delay to prevent accidental completion.
  await pause(140)
  await page.keyboard.press('Enter')
  await page.locator('.cm-line', {hasText: "await 弹窗('祖国 你好')"}).waitFor()
  await page.getByTestId('save').click()
  await until(async () => (await readCode()).includes("await 弹窗('祖国 你好')"), '写入事件模块')
  const code = await readCode()
  const design = await readDesign()
  assert.equal(design.controls[0].events.click, '按钮1被单击')
  assert.equal(design.controls[0].text, '点我问好')
  console.log('通过  双击生成中文事件、tc 拼音补全、保存设计与 JavaScript')

  await configureProjects(page, '问候卡片', 'hello')
  let child = await run(app, page)
  await checkPopup(app, child, '发送按钮')
  assert.equal(await child.locator('[data-name="次数标签"]').innerText(), '已发送 1 次')
  await child.getByRole('switch').click()
  const entry = child.locator('[data-name="问候内容"] input')
  await entry.focus()
  await entry.dispatchEvent('keydown', {key: 'Enter', isComposing: true})
  await child.evaluate(
    () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
  assert.equal(await child.locator('[data-name="次数标签"]').innerText(), '已发送 1 次')
  await entry.press('Enter')
  await child.getByText('已发送 2 次', {exact: true}).waitFor()
  assert.equal(await app.evaluate(() => globalThis.recordedDialogs.length), 1)
  await stop(page, child)
  console.log('通过  问候模板弹窗、输入框回车、关闭弹窗选项、计数和停止')

  await openDesign(app, page, designFile)
  assert.equal(await button.innerText(), '点我问好')
  await button.dblclick()
  await page.locator('.cm-focused').waitFor()
  assert.equal((await editor.innerText()).match(/export async function 按钮1被单击/g)?.length, 1)
  assert.equal(await readCode(), code)
  await page.locator('[data-mode=design]').click()
  child = await run(app, page)
  await checkPopup(app, child, '按钮1')
  await stop(page, child)
  assert.equal(app.windows().length, 1)
  console.log('通过  切换项目后重开、事件定位无重复、运行、停止、窗口隔离')

  await writeFile(eventFile, code + '\n// 外部更新\n')
  await page.locator('.external-alert').waitFor()
  await page.getByRole('button', {name: '重新加载', exact: true}).click()
  await page.locator('.external-alert').waitFor({state: 'detached'})
  await page.locator('[data-mode=code]').click()
  await page.locator('.cm-line', {hasText: '外部更新'}).waitFor()
  await page.locator('[data-mode=design]').click()
  await page.locator('[data-prop=text] input').fill('本地未保存')
  await writeFile(eventFile, code)
  await page.getByTestId('save').click()
  await page.getByRole('heading', {name: '磁盘上的项目已更改'}).waitFor()
  await page.getByRole('button', {name: '取消', exact: true}).click()
  assert.equal(await readCode(), code)
  assert.deepEqual(await readDesign(), design)
  await page.locator('.external-alert button').first().click()
  await page.locator('dialog').getByText('重新加载', {exact: true}).click()
  await page.locator('.external-alert').waitFor({state: 'detached'})
  assert.equal(await button.innerText(), '点我问好')
  console.log('通过  文件监视、外部编辑重载、取消覆盖保护磁盘版本')

  await page.getByTestId('build').click()
  const result = page.getByTestId('show-package')
  await result.waitFor({timeout: 90000})
  const [folder] = await readdir(join(project, 'out'))
  const output = join(project, 'out', folder)
  const built = await result.getAttribute('title')
  assert.ok(built.startsWith(output))
  assert.ok(basename(built).startsWith(name))
  await app.close()
  const standalone = join(test.home, '脱离设计器')
  await rename(output, standalone)
  await rename(project, project + '-已移走')
  const independent = await test.launch({binary: executable(standalone, name)})
  await checkStandalone(independent.app, independent.page, '按钮1')
  await screenshot(independent.page, 'independent')
  await independent.app.close()
  console.log('通过  离线打包、关闭设计器、移走源码和产物后独立启动及触发事件')
  assert.deepEqual(test.errors, [])
} finally {
  await test.cleanup()
}
