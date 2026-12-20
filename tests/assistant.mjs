import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir, writeFile, readFile, rm, readdir, rename, access} from 'node:fs/promises'
import {join, dirname, delimiter} from 'node:path'
import {
  configureProjects,
  openDesign,
  sandbox,
  run,
  stop,
  checkPopup,
  checkStandalone,
  executable,
  mod,
  mac,
  screenshot,
  until
} from './electron.mjs'
import {samplePlan} from '../src/assistant/recipes.js'
import {findAgent} from '../desktop/agents.cjs'

// CI never logs in, reads an account or contacts a model. Run both real
// child-process paths with isolated deterministic stand-ins on PATH.
async function provideClients(home) {
  const bin = join(home, 'local clients')
  const dirs = [bin, dirname(process.execPath)]
  for (const name of ['codex', 'claude']) {
    const file =
      process.platform === 'win32'
        ? join(
            bin,
            'node_modules',
            name === 'codex' ? '@openai/codex/bin/codex.js' : '@anthropic-ai/claude-code/cli.js'
          )
        : join(bin, name)
    await mkdir(dirname(file), {recursive: true})
    await writeFile(
      file,
      String.raw`#!/usr/bin/env node
    const fs=require('node:fs')
    const prompt=fs.readFileSync(0,'utf8')
    const {base,design,code}=JSON.parse(prompt.split('当前项目 ')[1].split('\n')[0])
    const {request,selected}=JSON.parse(prompt.split('用户需求 ')[1])
    const isCodex=process.argv.includes('exec')
    if(request==='取消'){
       fs.writeFileSync(process.env.ED_TEST_SIGNAL,process.cwd())
       setTimeout(()=>{},60000)
    }
    else if(request==='无效方案')console.log('invalid')
    else{
      if(request==='继续改草稿'&&(design.controls[0].text!=='问好'||!code.includes('问候事件')))process.exit(1)
      const plan=request==='继续改草稿'?
        {version:1,base,title:'再调整配色',changes:[
        {op:'set',name:'按钮1',props:{variant:'secondary'}},
        {op:'add',name:'隐藏标签',type:'label',props:{hidden:true,x:24,y:24}}]}
        :isCodex?{
        version:1,base,title:'新建问候事件',
        changes:[{op:'set',name:selected[0],props:{text:'问好'},events:{click:'问候事件'}}],
        append:"export async function 问候事件(事件) {\n  await 弹窗('祖国 你好')\n}"
      }:{version:1,base,title:'重命名窗口',changes:[{op:'set',name:'主窗口',props:{text:'今日记录'}}]}
      setTimeout(()=>{
        if(isCodex)fs.writeFileSync('reply.txt',JSON.stringify(plan))
        else console.log(JSON.stringify(plan))
      },request==='稍后返回'?1200:0)
    }`,
      {mode: 0o700}
    )
    const program = await findAgent(name, dirs)
    assert.ok(program.file === file || program.args.includes(file))
  }
  process.env.PATH = [...dirs, process.env.PATH].join(delimiter)
}

async function verifyPreview(app, project, file) {
  const html = await readFile(join(project, file), 'utf8')
  assert.doesNotMatch(html, /祖国 你好|window\.窗口服务/)
  const next = app.waitForEvent('window', {timeout: 12000})
  await app.evaluate(
    async ({BrowserWindow}, path) => {
      const win = new BrowserWindow({
        // Background windows may stop painting before Playwright captures the preview.
        show: true,
        width: 760,
        height: 640,
        webPreferences: {
          sandbox: true,
          nodeIntegration: false,
          contextIsolation: true,
          partition: 'preview-test'
        }
      })
      await win.loadFile(path)
    },
    join(project, file)
  )
  const page = await next
  await page.waitForFunction(() => document.visibilityState === 'visible')
  await page.locator('[data-name="计数按钮"] button').click()
  assert.equal(await page.locator('[data-name="计数结果"]').innerText(), '0 次')
  assert.equal(await page.evaluate(() => typeof window.studio), 'undefined')
  await screenshot(page, 'agent-preview')
  const win = await app.browserWindow(page)
  await win.evaluate(w => w.close())
}

async function count(child) {
  const result = child.locator('[data-name="统计数"]')
  assert.equal(await result.innerText(), '0 次')
  for (let i = 1; i <= 3; i++) {
    await child.locator('[data-name="计数按钮"] button').click()
    assert.equal(await result.innerText(), i + ' 次')
  }
  await child.locator('[data-name="清零按钮"] button').click()
  assert.equal(await result.innerText(), '0 次')
}

const test = await sandbox()
const name = '协作项目'
const dir = join(test.projects, name)
const file = f => join(dir, f)
const read = async () => ({
  design: JSON.parse(await readFile(file('design.json'), 'utf8')),
  code: await readFile(file('event.js'), 'utf8')
})
function cli(command, input) {
  return JSON.parse(
    execFileSync(process.execPath, ['designer.cjs', command, ...(input ? ['-'] : [])], {
      cwd: dir,
      encoding: 'utf8',
      input
    })
  )
}
try {
  process.env.ED_TEST_SIGNAL = join(test.home, '已启动.txt')
  await provideClients(test.home)
  const {app, page} = await test.launch({binary: process.env.ED_DESIGNER})
  await app.evaluate(({clipboard}) => {
    // Exercise the IPC path without touching the user's actual clipboard.
    clipboard.writeText = async text => {
      if (globalThis.rejectCopy) throw new Error('剪贴板占用')
      globalThis.taskText = text
    }
  })
  const win = await app.browserWindow(page)
  const button = label => page.getByRole('button', {name: label, exact: true})
  const tool = page.getByTestId('assistant')
  const prompt = page.getByLabel('描述需求')
  const provider = page.getByLabel('选择 AI 工具')
  const code = page.locator('[data-mode=code]')
  const design = page.locator('[data-mode=design]')
  const accept = page.getByTestId('accept-plan')
  const review = page.locator('dialog.review')
  const dirty = page.locator('.project-name .modified-dot')
  const node = label => page.getByTestId('canvas').locator('[data-name="' + label + '"]')
  const input = key => page.locator('[data-prop="' + key + '"] input')
  const save = async () => {
    await page.getByTestId('save').click()
    await dirty.waitFor({state: 'detached'})
  }
  const adopt = async () => {
    await accept.click()
    await review.waitFor({state: 'detached'})
  }
  const generate = async text => {
    await prompt.fill(text)
    await page.getByTestId('ai-generate').click()
  }
  await tool.click()
  await page.locator('[data-recipe=night]').click()
  await review.waitFor()
  await review.locator('.window-caption', {hasText: '星夜问候'}).waitFor()
  await screenshot(page, 'night-example')
  await adopt()
  await node('清零按钮').waitFor()
  await button('撤销').click()
  await dirty.waitFor({state: 'detached'})
  await node('发送按钮').click()
  await node('问候内容').click({modifiers: ['Shift']})
  await tool.click()
  await button('项目技能').click()
  await provider.selectOption('codex')
  await prompt.fill('调整选中控件')
  await app.evaluate(() => {
    globalThis.rejectCopy = true
  })
  await page.getByTestId('ai-handoff').click()
  await page.getByTestId('project-name').fill('首次交接')
  await page.locator('.folder-picker').click()
  await page.getByTestId('create-project').click()
  await page.getByText(/无法写入剪贴板/).waitFor()
  const taskArea = page.getByLabel('任务内容')
  await taskArea.waitFor()
  const text = await taskArea.inputValue()
  const base = JSON.parse(
    execFileSync(process.execPath, ['designer.cjs', 'inspect'], {
      cwd: join(test.projects, '首次交接'),
      encoding: 'utf8'
    })
  ).base
  assert.ok(text.includes('base 为 ' + base))
  assert.ok(text.includes('当前选区为 发送按钮、问候内容。'), text)
  await app.evaluate(() => {
    globalThis.rejectCopy = false
  })
  await page.getByTestId('ai-handoff').click()
  await page.getByText('任务已复制，查看内容').click()
  assert.equal(await taskArea.inputValue(), text)
  assert.equal(await app.evaluate(() => globalThis.taskText), text)
  console.log('通过  首次保存交接、核对技能任务版本、剪贴板异步失败后手动复制及重试')
  await screenshot(page, 'assistant-task')
  await configureProjects(page, name)
  const initial = await read()
  await button('用 AI 设计').click()
  await prompt.waitFor()
  await prompt.dispatchEvent('keydown', {key: 'Escape', isComposing: true})
  assert.ok(await prompt.isVisible())
  await page.keyboard.press('Escape')
  await prompt.waitFor({state: 'detached'})
  const search = page.getByPlaceholder('搜索控件')
  await search.fill('anniu')
  await search.dispatchEvent('keydown', {key: 'Enter', isComposing: true})
  assert.equal(await node('按钮1').count(), 0)
  await search.press('Enter')
  await node('按钮1').waitFor()
  await search.clear()
  await save()
  const one = await read()
  if (!mac) await page.keyboard.press(mod + '+k')
  else await tool.click()
  await tool.click()
  await node('按钮1').click({button: 'right'})
  await page.locator('.context-menu button', {hasText: '用 AI 调整选区'}).click()
  await page.locator('[data-recipe=greet]').click()
  await button('事件代码').click()
  await review.getByText(/祖国 你好/).waitFor()
  await button('丢弃方案').click()
  assert.deepEqual(await read(), one)
  await provider.selectOption('codex')
  await prompt.fill('给这个按钮添加问候事件')
  await screenshot(page, 'assistant')
  await prompt.press(mod + '+Enter')
  await review.waitFor()
  assert.equal(await review.locator('[data-name="按钮1"]').innerText(), '问好')
  await button('修改前').click()
  assert.equal(await review.locator('[data-name="按钮1"]').innerText(), '按钮')
  await button('事件代码').click()
  await review.getByText(/祖国 你好/).waitFor()
  await button('返回').click()
  await button('继续审阅').click()
  await button('继续调整').click()
  await generate('继续改草稿')
  await review.waitFor()
  assert.equal(await review.locator('[data-name="隐藏标签"]').count(), 0)
  await review.locator('summary', {hasText: '隐藏标签'}).click()
  await review.locator('.review-outline').waitFor()
  await review.locator('[data-name="隐藏标签"]').waitFor()
  await adopt()
  assert.equal(await node('按钮1').innerText(), '问好')
  assert.deepEqual(await read(), one)
  await button('撤销').click()
  await dirty.waitFor({state: 'detached'})
  await code.click()
  await page.locator('.cm-editor').waitFor()
  assert.ok(!(await page.locator('.cm-content').innerText()).includes('问候事件'))
  await design.click()
  await button('重做').click()
  await save()
  assert.ok((await read()).code.startsWith(initial.code))
  assert.equal((await read()).design.controls[0].events.click, '问候事件')
  assert.equal((await read()).design.controls[0].variant, 'secondary')
  assert.equal((await read()).design.controls[1].hidden, true)
  console.log('通过  选区、离线示例、模拟 Codex 进程、迭代草稿、隐藏图层定位、审阅前后版本、联合撤销和保存')
  await tool.click()
  await provider.selectOption('claude')
  await generate('取消')
  const temporary = await until(
    () => readFile(process.env.ED_TEST_SIGNAL, 'utf8').catch(() => null),
    '等待子进程启动'
  )
  await page.getByTestId('ai-cancel').click()
  await page.getByText('已取消生成', {exact: true}).waitFor()
  await assert.rejects(access(temporary), {code: 'ENOENT'})
  await generate('无效方案')
  await page.locator('.assistant-error').waitFor()
  assert.match(await page.locator('.assistant-error').innerText(), /JSON/)
  await button('保留需求，改用项目技能').click()
  assert.equal(await page.getByLabel('描述需求').inputValue(), '无效方案')
  await page.getByTestId('ai-handoff').waitFor()
  await button('生成方案').click()
  await generate('稍后返回')
  await page.locator('[data-tool=label]').click()
  await review.waitFor()
  assert.equal(await accept.isDisabled(), true)
  await button('丢弃方案').click()
  await button('撤销').click()
  await generate('修改窗口标题')
  await adopt()
  await save()
  assert.equal((await read()).design.window.text, '今日记录')
  console.log('通过  模拟 Claude Code 进程、取消、错误信息和生成时继续编辑的过期保护')
  await rm(file('.agents'), {recursive: true})
  await tool.click()
  await button('项目技能').click()
  await page.getByTestId('ai-install').click()
  await page.getByText('技能已就绪', {exact: true}).waitFor()
  await access(file('.agents/skills/electron-designer/SKILL.md'))
  await access(file('.claude/skills/electron-designer/SKILL.md'))
  await prompt.fill('保留问候，添加计数')
  for (const id of ['claude', 'codex']) {
    await provider.selectOption(id)
    await page.getByTestId('ai-handoff').click()
    const start = (id === 'codex' ? '$' : '/') + 'electron-designer 保留问候，添加计数'
    await until(
      () =>
        app.evaluate(
          (_el, start) =>
            globalThis.taskText?.startsWith(start) && globalThis.taskText.includes('designer.cjs propose'),
          start
        ),
      '技能任务'
    )
  }
  const before = await read()
  const raw = await samplePlan(before, 'counter')
  assert.equal(cli('preview', raw).changes.filter(r => r.kind === 'added').length, 5)
  const render = cli('render', raw)
  await verifyPreview(app, dir, render.preview)
  assert.equal(cli('propose', raw).proposal, 'designer.plan.json')
  await page.bringToFront()
  await button('审阅方案').click()
  await review.waitFor()
  await screenshot(page, 'review-plan')
  assert.deepEqual(await read(), before)
  await adopt()
  await node('计数结果').waitFor()
  await save()
  console.log('通过  补装项目技能、两种任务格式、独立 CLI 离线 HTML 预览、提案通知及采用')
  await node('计数结果').click()
  await input('name').fill('统计数')
  await input('name').press('Enter')
  await node('统计数').waitFor()
  await button('撤销').click()
  await node('计数结果').waitFor()
  await button('重做').click()
  await node('统计数').waitFor()
  await save()
  const beforeSearch = await read()
  await code.click()
  const lookup = page.getByLabel('搜索事件')
  for (const term of ['', '统计数', '无匹配控件']) {
    await lookup.fill(term)
    await lookup.press('Enter')
    assert.equal(await dirty.count(), 0)
    assert.ok(await lookup.evaluate(el => el === document.activeElement))
  }
  await lookup.fill('zjcs')
  await page.locator('.nav-handler', {hasText: '增加次数'}).waitFor()
  await lookup.dispatchEvent('keydown', {key: 'Enter', isComposing: true})
  assert.ok(await lookup.evaluate(el => el === document.activeElement))
  await lookup.press('Enter')
  await page.locator('.cm-focused .cm-activeLine', {hasText: '增加次数'}).waitFor()
  assert.equal(await dirty.count(), 0)
  await page.locator('.nav-node').first().click()
  await page.locator('.cm-focused').waitFor()
  assert.equal(await dirty.count(), 0)
  const wrap = button('自动换行')
  assert.equal(await wrap.getAttribute('aria-pressed'), 'true')
  await wrap.click()
  await page.locator('.cm-content:not(.cm-lineWrapping)').waitFor()
  await wrap.click()
  await page.locator('.cm-content.cm-lineWrapping').waitFor()
  await save()
  const renamed = await read()
  assert.deepEqual(renamed, beforeSearch)
  console.log('通过  空搜索和未绑定事件回车不会新增函数，中文选词与拼音定位不改变设计和源码')
  assert.equal(renamed.code.match(/组件.统计数/g).length, 2)
  assert.ok(!renamed.code.includes('组件.计数结果'))
  await design.click()
  await configureProjects(page, '其他项目')
  await openDesign(app, page, file('design.json'))
  assert.equal(await page.locator('.proposal-alert').count(), 0)
  const child = await run(app, page)
  await checkPopup(app, child, '按钮1')
  await count(child)
  await screenshot(child, 'counter-running')
  await stop(page, child)
  console.log('通过  重命名同步引用、拼音查事件、切换换行、重开、问候弹窗、计数清零和停止')
  await node('按钮1').click()
  await input('text').fill('本地问好')
  const disk = await read()
  disk.design.controls[0].x = 64
  await writeFile(file('design.json'), JSON.stringify(disk.design))
  await button('对比改动').click()
  await adopt()
  assert.equal(await node('按钮1').innerText(), '本地问好')
  assert.equal(await node('按钮1').evaluate(e => e.offsetLeft), 64)
  await dirty.waitFor()
  await save()
  await node('按钮1').click()
  await input('text').fill('保留草稿')
  const other = await read()
  other.design.controls[0].text = '外部问候'
  other.design.controls[0].y = 40
  await writeFile(file('design.json'), JSON.stringify(other.design))
  await button('对比改动').click()
  await review.waitFor()
  assert.equal(await accept.isDisabled(), true)
  await button('使用磁盘').click()
  assert.equal(await review.locator('[data-name="按钮1"]').innerText(), '外部问候')
  await button('保留本地').click()
  assert.equal(await review.locator('[data-name="按钮1"]').innerText(), '保留草稿')
  await screenshot(page, 'review-conflict')
  await writeFile(file('event.js'), other.code + '\n// 复核时又修改了文件\n')
  await accept.click()
  await review.getByText(/磁盘文件又有更改/).waitFor()
  await button('返回').click()
  await button('对比改动').click()
  await button('保留本地').click()
  await adopt()
  await save()
  const merged = await read()
  assert.equal(merged.design.controls[0].text, '保留草稿')
  assert.equal(merged.design.controls[0].y, 40)
  assert.match(merged.code, /复核时又修改了文件/)
  console.log('通过  外部编辑合并、冲突选择、审阅时磁盘再变化与草稿保护')
  // One conflicting property and three conflicting code blocks across two
  // pages. Preserve both parties' independent comments around those blocks.
  const annotated = (suffix, rows) =>
    Array.from({length: 9}, (_, i) => '// 注释' + (i + 1) + (rows.includes(i + 1) ? suffix : '')).join('\n') +
    '\n' +
    merged.code
  const editScript = async source => {
    await code.click()
    await page.locator('.cm-content').click()
    await page.keyboard.press(mod + '+a')
    await page.keyboard.insertText(source)
    await design.click()
  }
  await editScript(annotated('', []))
  await save()
  await editScript(annotated('本地', [1, 3, 5, 7]))
  await node('按钮1').click()
  await input('x').fill('48')
  await input('x').press('Enter')
  const source = await read()
  source.design.controls[0].x = 88
  await writeFile(file('design.json'), JSON.stringify(source.design))
  await writeFile(file('event.js'), annotated('外部', [3, 5, 7, 9]))
  await button('对比改动').click()
  const conflictRow = label => review.getByRole('group', {name: label, exact: true})
  const choose = async (label, side) =>
    conflictRow(label).getByRole('button', {name: side, exact: true}).click()
  await choose('按钮1 · 左边', '保留本地')
  await choose('event.js · 原第 3 行起', '使用磁盘')
  await choose('event.js · 原第 5 行起', '保留本地')
  assert.equal(await accept.isDisabled(), true)
  await screenshot(page, 'review-parts')
  await button('下一页冲突').click()
  await choose('event.js · 原第 7 行起', '使用磁盘')
  assert.equal(await accept.isEnabled(), true)
  await button('上一页冲突').click()
  await adopt()
  assert.equal(await node('按钮1').evaluate(e => e.offsetLeft), 48)
  await save()
  const combined = await read()
  assert.equal(
    combined.code,
    annotated('外部', [3, 7, 9]).replace('注释1', '注释1本地').replace('注释5', '注释5本地')
  )
  const invalid = structuredClone(combined.design)
  invalid.controls[0].events.click = '不存在的事件'
  await writeFile(file('design.json'), JSON.stringify(invalid))
  await button('对比改动').click()
  await review.getByText(/无法合并/).waitFor()
  await button('保留本地').click()
  await adopt()
  await save()
  assert.deepEqual(await read(), combined)
  console.log('通过  按控件与事件段分别选择、保留双方独立编辑、无效合并后保留完整项目')
  await page.getByTestId('build').click()
  await page.getByTestId('show-package').waitFor({timeout: 90000})
  const [folder] = await readdir(file('out'))
  const build = file(join('out', folder))
  await node('按钮1').click()
  await input('text').fill('关闭前保存')
  await dirty.waitFor()
  await app.evaluate(({dialog}) => {
    dialog.showMessageBoxSync = (_win, options) => options.buttons.indexOf('继续编辑')
  })
  await win.evaluate(w => w.close())
  await dirty.waitFor()
  assert.equal((await read()).design.controls[0].text, '保留草稿')
  await app.evaluate(({dialog}) => {
    dialog.showMessageBoxSync = (_win, options) => options.buttons.indexOf('保存并关闭')
  })
  const closed = page.waitForEvent('close', {timeout: 14000})
  await win.evaluate(w => w.close())
  await closed
  assert.equal((await read()).design.controls[0].text, '关闭前保存')
  await app.close().catch(() => {})
  const standalone = join(test.home, '独立的协作应用')
  await rename(build, standalone)
  await rename(dir, dir + '-已移走')
  const launched = await test.launch({binary: executable(standalone, name)})
  await checkStandalone(launched.app, launched.page, '按钮1')
  assert.equal(await launched.page.locator('[data-name="按钮1"]').innerText(), '保留草稿')
  await count(launched.page)
  await launched.app.close()
  console.log('通过  关闭时继续编辑或保存、移走项目源码、独立启动打包应用并验证问候与计数')
  await rm(process.env.ED_TEST_SIGNAL, {force: true})
  const closing = await test.launch({binary: process.env.ED_DESIGNER})
  await closing.page.getByTestId('assistant').click()
  await closing.page.getByLabel('选择 AI 工具').selectOption('claude')
  await closing.page.getByLabel('描述需求').fill('取消')
  await closing.page.getByTestId('ai-generate').click()
  const path = await until(
    () => readFile(process.env.ED_TEST_SIGNAL, 'utf8').catch(() => null),
    '等待退出前的子进程'
  )
  const finalWin = await closing.app.browserWindow(closing.page)
  const finished = closing.page.waitForEvent('close', {timeout: 14000})
  await finalWin.evaluate(w => w.close())
  await finished
  await assert.rejects(access(path), {code: 'ENOENT'})
  await closing.app.close().catch(() => {})
  console.log('通过  生成中关闭窗口，确认子进程退出并删除临时目录')
  assert.deepEqual(test.errors, [])
} finally {
  if (test.errors.length) console.error(test.errors)
  await test.cleanup()
}
