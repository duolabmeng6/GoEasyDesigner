import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile, mkdtemp, rm, readdir, writeFile, realpath, symlink} from 'node:fs/promises'
import {execFileSync, spawnSync} from 'node:child_process'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {
  catalog,
  revision,
  prepareChange,
  checkProject,
  compareControls,
  layoutWarnings
} from '../src/assistant/changes.js'
import {createProject, initialData, openProject} from '../desktop/projects.cjs'
import {newWindow, controls, makeControl} from '../window/src/model.js'
import {projectFiles, appFiles} from '../window/package.cjs'
import {skillTask} from '../src/assistant/task.js'

test('技能任务保留超过 12 项的选区，长名称回退到有版本约束的完整索引区间', () => {
  const design = newWindow()
  design.controls = Array.from({length: 2000}, (_, i) => ({id: String(i), name: '控件' + i}))
  const text = skillTask('codex', '调整布局', 'a1', design, design.controls.slice(0, 15))
  assert.ok(text.startsWith('$electron-designer 调整布局'))
  assert.ok(text.includes('控件13、控件14。'))
  assert.ok(!text.includes('控件15'))
  for (const item of design.controls) item.name = item.name.repeat(20)
  const selection = design.controls.filter((_, index) => index % 2 === 0 || index < 6)
  const task = skillTask('claude', '改'.repeat(5000), 'a2', design, selection)
  assert.ok(task.startsWith('/electron-designer '))
  assert.ok(task.includes('base 为 a2'))
  assert.ok(task.includes('0-6,8,10,12,14,16'))
  assert.ok(task.includes('1996,1998。'))
  assert.ok(task.length < 12000)
  assert.ok(!skillTask('claude', '整个窗口', 'a3', design, [design.window]).includes('选区'))
})

const code = "import {弹窗, 组件} from './api.js'\r\n// 手写代码\r\n"
const app = () => ({design: newWindow(), code})
const add = {
  op: 'add',
  type: 'button',
  name: '问候',
  props: {x: 10, y: 50, text: '你好'},
  events: {click: '问候被单击'}
}
const append = "export async function 问候被单击(事件) {\n  await 弹窗('祖国 你好')\n}"
const plan = async (source, fields = {}) =>
  JSON.stringify({base: await revision(source), version: 1, changes: [add], append, ...fields})

test('同一份方案修改界面和中文事件，保留手写文本、CRLF、旧标识和原始对象', async () => {
  const original = app()
  const raw = await plan(original, {
    changes: [
      {op: 'set', name: '主窗口', props: {text: '问候'}},
      {op: 'add', name: '容器1', type: 'container', props: {x: 20, y: 30}},
      {...add, parent: '容器1'}
    ]
  })
  const next = await prepareChange(original, '```json\n' + raw + '\n```')
  assert.deepEqual(original, app())
  assert.equal(next.design.window.text, '问候')
  assert.equal(next.design.controls[1].parent, next.design.controls[0].id)
  assert.equal(next.code, code + '\r\n' + append.replaceAll('\n', '\r\n') + '\r\n')
  const changed = await prepareChange(
    next,
    await plan(next, {
      changes: [{op: 'set', name: '问候', props: {width: 149}, events: {click: null}}],
      edits: [{find: "await 弹窗('祖国 你好')", replace: "await 弹窗('$&')"}],
      append: ''
    })
  )
  assert.equal(changed.design.controls[1].id, next.design.controls[1].id)
  assert.deepEqual(changed.design.controls[1].events, {})
  assert.ok(changed.code.includes("弹窗('$&')"))
  assert.deepEqual(compareControls(next.design, changed.design)[0].keys.toSorted(), ['events', 'width'])
  const removed = await prepareChange(
    changed,
    await plan(changed, {changes: [{op: 'remove', name: '问候'}], append: ''})
  )
  assert.equal(removed.design.controls.length, 1)
  assert.equal(removed.code, changed.code)
})

test('仅接受与本次设计和源代码一致的方案，检查格式、嵌套、属性、事件导出与精确替换', async () => {
  const source = app()
  const raw = await plan(source)
  await assert.rejects(prepareChange({...source, code: code + ' '}, raw), /版本/)
  await assert.rejects(prepareChange({...source, design: newWindow('已编辑')}, raw), /版本/)
  await assert.rejects(prepareChange(source, '不完整'), /JSON/)
  for (const [fields, pattern] of [
    [{version: 2}, /版本/],
    [{command: 'unexpected'}, /不支持/],
    [{changes: [{...add, props: {unknown: 0}}]}, /不支持/],
    [{changes: [{...add, props: {id: 'x'}}]}, /不支持/],
    [{changes: [{...add, props: JSON.parse('{"__proto__":{"x":1}}')}]}, /不支持/],
    [{changes: [{...add, props: {x: 2000}}]}, /超出/],
    [{changes: [{...add, parent: '未创建'}]}, /父容器/],
    [{changes: [{...add, events: {input: '问候被单击'}}]}, /事件/],
    [{changes: [{...add, type: 'constructor'}]}, /未知控件/],
    [{changes: [add, add]}, /同名/],
    [{changes: [{op: 'remove', name: '主窗口'}]}, /删除主窗口/],
    [{changes: [], append: ''}, /没有改变/],
    [{append: 'function 问候被单击() {}'}, /缺少导出/],
    [{append: append + '\n组件.消失.文本=1'}, /不存在的控件/],
    [{append: append + '\nconst ='}, /Unexpected token/],
    [{edits: [{find: '// 不存在', replace: ''}]}, /恰好出现一次/],
    [{edits: [{find: '\\r', replace: ''}]}, /恰好出现一次/]
  ])
    await assert.rejects(prepareChange(source, await plan(source, fields)), pattern)
  assert.deepEqual(source, app())
  assert.equal(Object.prototype.x, undefined)
})

test('静态检查不执行事件或导入项目模块', () => {
  const original = app()
  assert.doesNotThrow(() =>
    checkProject({
      ...original,
      code: "import './missing.mjs'\nthrow Error('仅运行时执行')\n// 组件.未定义.文本=1"
    })
  )
  assert.deepEqual(Object.keys(catalog()), Object.keys(controls))
  assert.deepEqual(catalog('button').button.events, controls.button.events)
  assert.throws(() => catalog('toString'), /未知/)
})

async function standalone(t) {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'ed-agent-')))
  t.after(() => rm(parent, {recursive: true, force: true, maxRetries: 4}))
  const item = await createProject(parent, '我的桌面工具', await initialData('blank', '我的桌面工具'))
  const {dir} = item
  const run = (cmd, raw, ...args) =>
    JSON.parse(
      execFileSync(process.execPath, [join(dir, 'designer.cjs'), cmd, ...args], {
        cwd: parent,
        encoding: 'utf8',
        input: raw
      })
    )
  const fail = (cmd, raw) => {
    const result = spawnSync(process.execPath, ['designer.cjs', cmd], {
      cwd: dir,
      encoding: 'utf8',
      input: raw
    })
    assert.equal(result.status, 1)
    return JSON.parse(result.stderr).error
  }
  return {item, dir, run, fail}
}

test('仓库和应用都提供两种技能入口，成对的操作说明和文件参数保持一致', async () => {
  for (const directory of ['.', 'window']) {
    const [codex, claude] = await Promise.all(
      ['.agents', '.claude'].map(client =>
        readFile(
          join(import.meta.dirname, '..', directory, client, 'skills/electron-designer/SKILL.md'),
          'utf8'
        )
      )
    )
    assert.equal(codex, claude)
    assert.match(codex, /^---\nname: electron-designer\ndescription: .+\n---\n/u)
    for (const command of ['preview', 'render', 'propose', 'apply'])
      assert.ok(codex.includes('node designer.cjs ' + command + ' plan.json'))
  }
})

test('两个项目级技能和示例从独立目录运行，提案可预览，直接应用有备份，旧提案不能覆盖新项目', async t => {
  const {dir, run, fail, item} = await standalone(t)
  const files = projectFiles.filter(s => s.endsWith('/SKILL.md'))
  assert.equal(files.length, 2)
  for (const name of ['.agents', '.claude']) {
    const skill = await readFile(join(dir, name, 'skills/electron-designer/SKILL.md'), 'utf8')
    assert.match(skill, /^---\nname: electron-designer\ndescription: .+\n---\n/u)
    assert.match(skill, /ASSISTANT\.md/)
    assert.match(skill, /designer\.cjs propose/)
  }
  assert.ok(
    appFiles.every(
      n =>
        !n.startsWith('.') &&
        !n.startsWith('tools/') &&
        !['designer.cjs', 'files.cjs', 'ASSISTANT.md'].includes(n)
    )
  )
  const doc = await readFile(join(dir, 'ASSISTANT.md'), 'utf8')
  const example = JSON.parse(doc.split('```json')[1].split('```')[0])
  example.base = run('inspect').base
  assert.equal(example.base, await revision(item))
  const raw = JSON.stringify(example)
  assert.deepEqual(run('catalog'), catalog())
  assert.equal(run('check').valid, true)
  assert.equal(run('preview', raw).eventCodeChanged, true)
  assert.equal(run('propose', raw).proposal, 'designer.plan.json')
  assert.equal(await readFile(join(dir, 'designer.plan.json'), 'utf8'), raw)
  assert.deepEqual((await openProject(dir)).raw, item.raw)
  const result = run('apply', raw)
  const saved = await openProject(dir)
  assert.equal(saved.design.controls[0].text, '打个招呼')
  assert.match(saved.code, /祖国 你好/)
  assert.deepEqual((await openProject(join(dir, result.backup))).raw, item.raw)
  assert.equal(run('check').base, result.saved)
  assert.match(fail('apply', raw), /版本/)
  assert.deepEqual((await openProject(dir)).raw, saved.raw)
  assert.equal((await readdir(dir)).filter(n => n.startsWith('.designer-backup-')).length, 1)
})

test('拒绝覆盖无关方案、无效代码和被替换的文件', async t => {
  const {dir, item, fail} = await standalone(t)
  const file = join(dir, 'designer.plan.json')
  await writeFile(file, '个人笔记')
  const raw = await plan(item)
  assert.match(fail('propose', raw), /JSON/)
  assert.equal(await readFile(file, 'utf8'), '个人笔记')
  assert.match(fail('apply', await plan(item, {append: 'export const ='})), /Unexpected token/)
  assert.deepEqual((await openProject(dir)).raw, item.raw)
  await rm(file)
  try {
    await symlink(join(dir, 'event.js'), file)
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') return
    throw error
  }
  assert.match(fail('propose', raw), /文件无效/)
  assert.deepEqual((await openProject(dir)).raw, item.raw)
})

test('独立预览不带用户脚本，设计数据被当成文本，文件名不复用', async t => {
  const {item, dir, run} = await standalone(t)
  const value = '</script><script>throw new Error("标签")</script>'
  const raw = await plan(item, {
    changes: [{...add, props: {text: value}}],
    append: append + '\n// 私有事件内容'
  })
  const first = run('render', raw, '-')
  const second = run('render', raw, '-')
  assert.equal(first.eventsEnabled, false)
  assert.notEqual(first.preview, second.preview)
  const html = await readFile(join(dir, first.preview), 'utf8')
  assert.ok(!html.includes(value))
  assert.doesNotMatch(html, /私有事件内容|祖国 你好/)
  assert.match(html, /script-src 'sha256-/)
  const data = JSON.parse(html.split('id="design">')[1].split('</script>')[0])
  assert.equal(data.controls[0].text, value)
  assert.equal((await openProject(dir)).design.controls.length, 0)
  assert.equal(run('check').bindings, 0)
})

test('布局报告只比较同层、同一选项卡的可见控件，控制输出长度', () => {
  const design = newWindow()
  const box = makeControl('tabs', '标签页', 12, 16)
  const first = makeControl('button', '确认', 10, 50, box.id)
  const second = makeControl('label', '问候', 10, 50, box.id, 1)
  design.controls.push(box, first, second)
  assert.deepEqual(layoutWarnings(design), [])
  second.page = 0
  assert.equal(layoutWarnings(design).length, 1)
  first.hidden = true
  assert.equal(layoutWarnings(design).length, 0)
  for (let n = 0; n < 10; n++) design.controls.push(makeControl('button', '重复' + n, 10, 50, box.id))
  assert.equal(layoutWarnings(design).length, 12)
})

test('两种工具在仓库和独立应用中使用一致的项目入口', async () => {
  for (const prefix of ['', 'window/']) {
    const files = await Promise.all(
      ['.agents', '.claude'].map(folder =>
        readFile(prefix + folder + '/skills/electron-designer/SKILL.md', 'utf8')
      )
    )
    assert.equal(files[0], files[1])
    assert.ok(files[0].includes('node designer.cjs render') && files[0].includes('node designer.cjs propose'))
  }
})
