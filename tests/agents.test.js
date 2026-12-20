import test from 'node:test'
import fs from 'node:fs'
import {setTimeout as pause} from 'node:timers/promises'
import assert from 'node:assert/strict'
import {join, dirname} from 'node:path'
import {tmpdir} from 'node:os'
import {mkdtemp, mkdir, rm, access, readFile, writeFile, symlink, chmod} from 'node:fs/promises'
import {
  createProject,
  initialData,
  checkSkills,
  readProposal,
  watchProject,
  saveProject
} from '../desktop/projects.cjs'
import {findAgent, buildPrompt, generate} from '../desktop/agents.cjs'
import {revision, prepareChange} from '../src/assistant/changes.js'

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'ed shell & 中文 '))
  t.after(() => rm(dir, {recursive: true, force: true, maxRetries: 5}))
  return dir
}

async function request() {
  const source = await initialData('hello')
  const snapshot = {json: JSON.stringify(source.design), code: source.code}
  const ids = [source.design.controls[3].id]
  return {source, task: {ids, snapshot, request: '请修改 "发送问候" \n $(不要执行) & hello > file'}}
}

test('给 AI 的文本只包含本次请求、选区、当前快照和控件规范', async () => {
  const {source, task} = await request()
  const prompt = await buildPrompt({...task.snapshot, dir: 'unwanted'}, task.request, task.ids)
  const actual = JSON.parse(prompt.split('当前项目 ')[1].split('\n')[0])
  assert.deepEqual(actual, {base: await revision(source), ...source})
  assert.deepEqual(JSON.parse(prompt.split('用户需求 ')[1]), {selected: ['发送按钮'], request: task.request})
  await assert.rejects(buildPrompt(task.snapshot, ' ', []), /需求/)
  await assert.rejects(buildPrompt({...task.snapshot, code: '文'.repeat(95000)}, '工作', []), /256 KB/)
  await assert.rejects(findAgent('bash'), /请选择/)
  await assert.rejects(generate('codex', task, {dirs: []}), /没有找到/)
})

async function executable(t, provider, body) {
  const bin = await temp(t)
  const win = process.platform === 'win32'
  const path = win
    ? join(
        bin,
        'node_modules',
        provider === 'codex' ? '@openai/codex/bin/codex.js' : '@anthropic-ai/claude-code/cli.js'
      )
    : join(bin, provider)
  await mkdir(dirname(path), {recursive: true})
  await writeFile(path, '#!/usr/bin/env node\n' + body)
  await chmod(path, 0o700)
  const dirs = [bin, dirname(process.execPath)]
  const tool = await findAgent(provider, dirs)
  assert.ok(tool.file === path || tool.args.includes(path))
  return dirs
}

for (const provider of ['codex', 'claude']) {
  test(provider + ' 只从标准输入收需求，在临时目录生成可审阅的方案并清理目录', async t => {
    const {source, task} = await request()
    const dirs = await executable(
      t,
      provider,
      String.raw`
      const fs = require('node:fs')
      const assert = require('node:assert/strict')
      const text = fs.readFileSync(0,'utf8')
      assert.ok(text.includes('$(不要执行)'))
      assert.ok(!process.argv.join(' ').includes('不要执行'))
      assert.equal(fs.readdirSync('.').length,0)
      const {base}=JSON.parse(text.split('当前项目 ')[1].split('\n')[0])
      const result=JSON.stringify({version:1,base,title:process.cwd(),changes:[{op:'set',name:'发送按钮',props:{text:'提交'}}]})
      if(process.argv.includes('exec')){
        assert.ok(process.argv.includes('read-only') && process.argv.includes('shell_tool'))
        fs.writeFileSync('reply.txt',result)
      }else{
        assert.equal(process.argv[process.argv.indexOf('--tools')+1],'')
        assert.ok(process.argv.includes('--no-session-persistence'))
        console.log(result)
      }
    `
    )
    const raw = await generate(provider, task, {dirs})
    assert.equal((await prepareChange(source, raw)).design.controls[3].text, '提交')
    await assert.rejects(access(JSON.parse(raw).title))
  })
}

test('取消与超时会终止进程，错误消息不泄漏命令行工具的原始日志', async t => {
  const {task} = await request()
  const dirs = await executable(t, 'claude', 'setTimeout(()=>{},30000)')
  const controller = new AbortController()
  const pending = generate('claude', task, {dirs, signal: controller.signal})
  setTimeout(() => controller.abort(), 240)
  await assert.rejects(pending, /取消/)
  await assert.rejects(generate('claude', task, {dirs, timeout: 150}), /超时/)
  const fail = await executable(t, 'claude', "console.error('secret-value login required');process.exit(1)")
  await assert.rejects(
    generate('claude', task, {dirs: fail}),
    err => err.message.includes('登录') && !err.message.includes('secret-value')
  )
  const malformed = await executable(t, 'claude', "console.log('not a plan')")
  await assert.rejects(generate('claude', task, {dirs: malformed}), /JSON/)
})

test('老项目可补装缺失的技能，不替换自定义文件或跟随符号链接', async t => {
  const root = await temp(t)
  const {dir} = await createProject(root, '窗口', await initialData('hello'))
  assert.equal(await checkSkills(dir), true)
  const doc = join(dir, 'ASSISTANT.md')
  const script = join(dir, 'designer.cjs')
  const original = await readFile(script)
  await rm(doc)
  assert.equal(await checkSkills(dir), false)
  await writeFile(script, '// 保留')
  await assert.rejects(checkSkills(dir, true), /已保留/)
  await assert.rejects(access(doc))
  assert.equal(await readFile(script, 'utf8'), '// 保留')
  await writeFile(script, original)
  await rm(join(dir, '.agents'), {recursive: true})
  assert.equal(await checkSkills(dir, true), true)
  await access(doc)
  await access(join(dir, '.agents/skills/electron-designer/SKILL.md'))
  const other = await temp(t)
  await rm(join(dir, '.agents'), {recursive: true})
  await symlink(other, join(dir, '.agents'), process.platform === 'win32' ? 'junction' : 'dir')
  await assert.rejects(checkSkills(dir, true), /已保留/)
  await assert.rejects(access(join(other, 'skills')))
})

test('方案提醒与原始项目外部修改分开监视', async t => {
  const item = await createProject(await temp(t), '窗口', await initialData('hello'))
  const {promise, resolve, reject} = Promise.withResolvers()
  const watcher = await watchProject(item, () => reject(new Error('不应产生磁盘冲突')), resolve)
  const timer = setTimeout(() => reject(new Error('方案通知超时')), 5000)
  t.after(() => {
    clearTimeout(timer)
    watcher()
  })
  await writeFile(join(item.dir, 'designer.plan.json'), '提案')
  assert.equal(await promise, true)
  assert.equal(await readProposal(item), '提案')
})

test('目录事件丢失时仍能区分方案增删、外部编辑与自身保存', async t => {
  const item = await createProject(await temp(t), '窗口', await initialData('hello'))
  const file = join(item.dir, 'designer.plan.json')
  const changes = [],
    plans = [],
    warnings = []
  t.mock.method(fs, 'watch', () => {
    throw new Error('监听不可用')
  })
  const close = await watchProject(
    item,
    () => changes.push('已关闭'),
    undefined,
    error => warnings.push(error.message)
  )
  assert.deepEqual(warnings, ['监听不可用'])
  close()
  fs.watch.mock.mockImplementation(() => ({on() {}, close() {}}))
  const stop = await watchProject(
    item,
    error => changes.push(error || '外部'),
    exists => plans.push(exists)
  )
  t.after(stop)
  const waitFor = async count => {
    for (let i = 0; i < 120 && plans.length < count; i++) await pause(50)
    assert.equal(plans.length, count)
  }
  await saveProject(item, {json: JSON.stringify(item.design), code: '// 编辑器保存\n'})
  await writeFile(file, '新提案')
  await waitFor(1)
  assert.deepEqual(plans, [true])
  assert.deepEqual(changes, [])
  await writeFile(join(item.dir, 'event.js'), '// 外部编辑\n')
  await rm(file)
  await waitFor(2)
  assert.deepEqual(plans, [true, false])
  assert.deepEqual(changes, ['外部'])
})
