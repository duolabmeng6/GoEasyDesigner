import assert from 'node:assert/strict'
import {join} from 'node:path'
import {readFile, access} from 'node:fs/promises'
import {dataFile, openData} from '../window/data.cjs'
import {checkStandalone, configureProjects, run, sandbox, screenshot, stop, until} from './electron.mjs'

const test = await sandbox()
const csv = join(test.home, '筛选结果.csv')
const projectName = '一页账本'
const example = name => readFile(new URL('../examples/PageLedger/' + name, import.meta.url))

function ledger(page) {
  const node = name => page.locator('[data-name="' + name + '"]')
  const input = name => node(name).locator('input')
  const set = (name, value) => input(name).fill(value)
  const tap = name => node(name).locator('button').click()
  const segment = (name, label) => node(name).getByRole('button', {name: label, exact: true}).click()
  const pick = (name, label) => node(name).locator('select').selectOption({label})
  const row = text => node('账目明细').locator('tr[aria-rowindex]').filter({hasText: text})
  const text = (name, value) => node(name).filter({hasText: value}).waitFor()
  const ready = () => text('存档状态', '本机')
  const edited = () => page.evaluate(async () => (await import('./api.js')).窗口.有未保存内容)
  const amount = async (balance, income, expense) => {
    assert.deepEqual(
      await Promise.all(['结余金额', '收入金额', '支出金额'].map(name => node(name).innerText())),
      [balance, income, expense]
    )
  }
  return {node, input, set, tap, segment, pick, row, text, ready, amount, edited}
}

async function checkLayout(page) {
  const result = await page.evaluate(() => {
    const root = document.documentElement
    const clipped = [...document.querySelectorAll('.kit-button span')]
      .filter(el => el.scrollWidth > el.clientWidth)
      .map(el => el.textContent)
    return {
      clipped,
      fits: root.scrollWidth <= root.clientWidth && root.scrollHeight <= root.clientHeight,
      size: [innerWidth, innerHeight]
    }
  })
  assert.deepEqual(result.clipped, [])
  if (result.size[0] >= 871 && result.size[1] >= 561) assert.ok(result.fits, JSON.stringify(result))
  return result
}

async function checkSmallDesktop(page) {
  const cdp = await page.context().newCDPSession(page)
  try {
    // Reproduce the Windows runner's 1024px desktop with a 16px frame,
    // then constrain the height. Very small viewports must still scroll.
    for (const [width, height] of [
      [1008, 660],
      [960, 600],
      [800, 500]
    ]) {
      await cdp.send('Emulation.setDeviceMetricsOverride', {
        width,
        height,
        deviceScaleFactor: 1,
        mobile: false
      })
      await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))))
      const {size, fits} = await checkLayout(page)
      assert.deepEqual(size, [width, height])
      assert.equal(fits, width !== 800)
      if (width === 1008) await screenshot(page, 'ledger-compact')
    }
  } finally {
    await cdp.send('Emulation.clearDeviceMetricsOverride')
    await cdp.detach()
  }
  console.log('通过  固定窗口适配小屏幕、保留极小屏滚动、中文按钮文字显示完整')
}

async function checkClose(app, child, studio) {
  const {set, input, text, edited} = ledger(child)
  await app.evaluate(({dialog}) => {
    globalThis.exitQuestions = []
    dialog.showMessageBoxSync = (_owner, options) => {
      globalThis.exitQuestions.push(options)
      return options.defaultId
    }
  })
  await set('搜索', '交通')
  assert.equal(await edited(), false)
  await set('搜索', '')
  await set('金额', '126.35')
  await text('存档状态', '有未保存')
  assert.equal(await edited(), true)
  if (studio) {
    await studio.bringToFront()
    await studio.getByTestId('run').click()
    await until(() => app.evaluate(() => globalThis.exitQuestions.length === 1), '停止时保留草稿')
    const owner = await app.browserWindow(studio)
    await owner.evaluate(win => win.close())
    assert.equal(studio.isClosed(), false)
  } else {
    const win = await app.browserWindow(child)
    await win.evaluate(win => win.close())
  }
  const questions = await app.evaluate(() => globalThis.exitQuestions)
  assert.equal(questions.length, studio ? 2 : 1)
  for (const prompt of questions) {
    assert.equal(prompt.defaultId, prompt.cancelId)
    assert.equal(prompt.buttons[prompt.cancelId], '继续编辑')
  }
  assert.equal(await input('金额').inputValue(), '126.35')
  await set('金额', '')
  assert.equal(await edited(), false)
}

async function checkTemplate(app, page) {
  await page.getByTestId('new').click()
  await page.locator('[data-template=ledger]').click()
  assert.equal(await page.getByTestId('project-name').inputValue(), projectName)
  await screenshot(page, 'ledger-template')
  await page.getByRole('button', {name: '取消', exact: true}).click()
  await configureProjects(page, projectName, 'ledger')
  const project = join(test.projects, projectName)
  for (const name of ['event.js', 'design.json', 'icon.icns', 'icon.png']) {
    assert.deepEqual(await readFile(join(project, name)), await example(name))
  }
  const child = await run(app, page)
  const {ready, set, tap, text, node, pick, amount, input, segment, row} = ledger(child)
  await ready()
  await text('空状态标题', '本月还没有账目')
  assert.equal(await node('导出').locator('button').isDisabled(), true)
  await checkLayout(child)
  await screenshot(child, 'ledger-empty')
  await checkClose(app, child, page)
  console.log('通过  搜索不拦截关闭，未保存金额时停止或退出设计器默认继续编辑，恢复原值后取消保护')
  await set('金额', '0.001')
  await tap('保存')
  await text('输入错误', '两位小数')
  assert.equal(await ledger(child).edited(), true)
  await set('金额', '0.10')
  await set('日期', '2023-02-29')
  await tap('保存')
  await text('输入错误', '日期不存在')
  await text('笔数', '共 0 笔')
  await set('日期', '2024-02-29')
  await pick('分类', '自定义')
  await set('自定分类', '数字订阅')
  const note = '=SUM(1,2) "按月续费的服务"'
  await set('备注', note)
  await input('备注').press('Enter')
  await row(note).waitFor()
  assert.equal(await row(note).locator('td').last().getAttribute('title'), note)
  await amount('−0.10', '0.00', '0.10')
  assert.equal(await ledger(child).edited(), false)
  await set('金额', '0.20')
  await set('备注', '早餐')
  await node('保存').locator('button').dblclick()
  await row('早餐').waitFor()
  await amount('−0.30', '0.00', '0.30')
  await segment('收支类型', '收入')
  await set('金额', '8500')
  await set('备注', '本月工资')
  await tap('保存')
  await row('本月工资').waitFor()
  await amount('8,499.70', '8,500.00', '0.30')
  await text('笔数', '共 3 笔')
  await screenshot(child, 'ledger')
  console.log('通过  一页账本模板、日期和金额校验、自定义分类、回车与双击、精确到分的收支和结余')
  await tap('上月')
  await text('空状态标题', '01 月')
  await amount('0.00', '0.00', '0.00')
  await tap('下月')
  await pick('分类筛选', '数字订阅')
  await set('搜索', '续费')
  await text('笔数', '筛选出 1 笔')
  await amount('−0.10', '0.00', '0.10')
  await app.evaluate(({dialog}, path) => {
    dialog.showSaveDialog = async (_owner, options) => {
      globalThis.suggestedName = options.defaultPath
      return {canceled: false, filePath: path}
    }
  }, csv)
  await tap('导出')
  await text('存档状态', '已导出 1 笔')
  assert.equal(await app.evaluate(() => globalThis.suggestedName), '一页账本-2024-02-筛选结果.csv')
  assert.equal(
    await readFile(csv, 'utf8'),
    '\ufeff"日期","收支","分类","金额（元）","备注"\r\n"2024-02-29","支出","数字订阅",-0.1,"\'=SUM(1,2) ""按月续费的服务"""\r\n'
  )
  await tap('清除筛选')
  await segment('收支筛选', '收入')
  await amount('8,500.00', '8,500.00', '0.00')
  await tap('清除筛选')
  await row('早餐').click()
  await text('录入标题', '修改账目')
  await set('日期', '2024-03-01')
  await set('金额', '18.70')
  await tap('保存')
  await text('存档状态', '修改已保存')
  await amount('−18.70', '0.00', '18.70')
  await pick('查看月份', '全部月份')
  await amount('8,481.20', '8,500.00', '18.80')
  await row('早餐').click()
  await app.evaluate(({dialog}) => {
    const confirm = dialog.showMessageBox
    dialog.showMessageBox = async (...args) => {
      dialog.showMessageBox = confirm
      await confirm(...args)
      return {response: 1}
    }
  })
  await tap('删除')
  await until(() => app.evaluate(() => globalThis.recordedDialogs.length === 1), '取消删除')
  await text('笔数', '共 3 笔')
  await tap('删除')
  await text('存档状态', '已删除')
  const messages = await app.evaluate(() => globalThis.recordedDialogs)
  assert.deepEqual(
    messages.map(x => x.title),
    ['删除账目', '删除账目']
  )
  assert.equal(messages[0].defaultId, messages[0].cancelId)
  assert.match(messages[0].message, /18\.70 元.*早餐/)
  await amount('8,499.90', '8,500.00', '0.10')
  await stop(page, child)
  console.log('通过  月份切换、分类和搜索、筛选后 CSV 全文、跨月更正、取消和确认删除')

  const resumed = await run(app, page)
  const again = ledger(resumed)
  await again.ready()
  await again.text('笔数', '共 2 笔')
  await again.amount('8,499.90', '8,500.00', '0.10')
  await again.row(note).click()
  assert.equal(await again.input('金额').inputValue(), '0.10')
  await again.set('金额', '17.51')
  const profile = await app.evaluate(({app}) => app.getPath('userData'))
  const file = dataFile(profile, project)
  const writer = openData(file)
  try {
    const data = JSON.parse(writer.read())
    const entry = data.账目.find(item => item.备注 === note)
    entry.金额分 = 125
    writer.save(JSON.stringify(data))
    await again.tap('保存')
    await again.text('存档状态', '版本有变化')
    assert.equal(await again.edited(), true)
    await again.tap('重新读取')
    await again.text('录入标题', '保留的草稿')
    await again.text('保存', '另存为新账目')
    assert.equal(await again.input('金额').inputValue(), '17.51')
    assert.equal(await again.edited(), true)
    await again.amount('8,498.75', '8,500.00', '1.25')
    assert.deepEqual(JSON.parse(writer.read()), data)
    await screenshot(resumed, 'ledger-conflict')
    await again.tap('保存')
    await again.text('笔数', '共 3 笔')
    await again.amount('8,481.24', '8,500.00', '18.76')
    assert.deepEqual(
      JSON.parse(writer.read()).账目.map(item => item.金额分),
      [1751, 850000, 125]
    )
  } finally {
    writer.close()
  }
  assert.equal(await again.edited(), false)
  await stop(page, resumed)
  console.log('通过  重开账本、并发修改拒绝覆盖、重新读取后保留草稿并另存')
}

async function checkRelease(binary) {
  const launch = async () => {
    const session = await test.launch({binary, profileName: 'ledger-user'})
    await checkStandalone(session.app, session.page)
    const dir = await session.app.evaluate(({app}) => app.getAppPath())
    for (const name of ['design.json', 'event.js', 'icon.png'])
      assert.deepEqual(await readFile(join(dir, name)), await example(name))
    for (const name of ['plan.json', 'layout.mjs', 'logic.js', 'WindowData'])
      await assert.rejects(access(join(dir, name)), {code: 'ENOENT'})
    const ui = ledger(session.page)
    await ui.ready()
    return {...session, ...ui}
  }
  const first = await launch()
  await first.text('笔数', '共 0 笔')
  await checkClose(first.app, first.page)
  await first.segment('收支类型', '收入')
  await first.set('金额', '5500')
  await first.set('备注', '工资到账')
  await first.tap('保存')
  await first.row('工资到账').waitFor()
  await first.set('金额', '19.90')
  await first.set('备注', '午餐')
  await first.tap('保存')
  await first.row('午餐').waitFor()
  await first.amount('5,480.10', '5,500.00', '19.90')
  assert.equal(await first.edited(), false)
  await first.app.close()
  const second = await launch()
  await second.text('笔数', '共 2 笔')
  await second.amount('5,480.10', '5,500.00', '19.90')
  await checkLayout(second.page)
  await screenshot(second.page, 'ledger-standalone')
  await checkSmallDesktop(second.page)
  await second.row('午餐').click()
  assert.equal(await second.edited(), false)
  await second.set('金额', '11.50')
  assert.equal(await second.edited(), true)
  await second.app.evaluate(({dialog}) => {
    dialog.showMessageBoxSync = (_owner, options) => options.buttons.indexOf('放弃并关闭')
  })
  const closed = second.app.waitForEvent('close', {timeout: 15000})
  const win = await second.app.browserWindow(second.page)
  await win.evaluate(win => win.close()).catch(() => {})
  await closed
  const reopened = await launch()
  await reopened.row('午餐').click()
  assert.equal(await reopened.input('金额').inputValue(), '19.90')
  await reopened.app.close()
  console.log('通过  独立账本没有设计器、技能或测试数据，退出进程后再启动，收入、支出及结余一致')
}

try {
  const {app, page} = await test.launch({binary: process.env.ED_DESIGNER})
  await checkTemplate(app, page)
  await app.close()
  if (process.env.ED_LEDGER) await checkRelease(process.env.ED_LEDGER)
  assert.deepEqual(test.errors, [])
} finally {
  await test.cleanup()
}
