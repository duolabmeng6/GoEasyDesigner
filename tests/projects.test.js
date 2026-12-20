import test from 'node:test'
import assert from 'node:assert/strict'
import {access, glob, mkdtemp, readFile, readdir, rm, symlink, writeFile, realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, normalize, relative} from 'node:path'
import {createProject, openProject, saveProject, watchProject, initialData} from '../desktop/projects.cjs'
import {checkName, projectFiles, packageProject} from '../window/package.cjs'

const MAX_FILE_BYTES = 8 * 1024 * 1024

function snapshot({design, code}) {
  return {json: JSON.stringify(design), code}
}

async function blank(t, name = '独立应用') {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'ed-project-')))
  t.after(() => rm(parent, {recursive: true, force: true, maxRetries: 4}))
  return createProject(parent, name, await initialData('blank', name))
}

test('拒绝路径、控制字符、Windows 保留设备名和原地覆盖', async t => {
  for (const name of [
    '',
    'a/b',
    '..',
    '.目录',
    'c:\\test',
    '文\u0000件',
    '文*件',
    'LPT1',
    'PRN.js',
    '目录.',
    ' a ',
    'a'.repeat(65)
  ]) {
    assert.throws(() => checkName(name), /项目名/)
  }
  const project = await blank(t)
  await assert.rejects(
    createProject(join(project.dir, '..'), '独立应用', await initialData('hello')),
    /已存在/
  )
  assert.deepEqual((await openProject(project.dir)).design.controls, [])
})

test('新项目仅包含清单内的文件，并保留完整的模板源码和已构建的控件', async t => {
  const project = await blank(t)
  const files = await readdir(project.dir, {recursive: true, withFileTypes: true})
  const names = files.filter(f => f.isFile()).map(f => relative(project.dir, join(f.parentPath, f.name)))
  assert.deepEqual(names.sort(), projectFiles.map(normalize).sort(), '新项目文件应与 projectFiles 清单一致')
  const read = file => readFile(join(project.dir, file), 'utf8')
  const template = join(import.meta.dirname, '../window')
  for await (const file of glob(['*.{cjs,js,mjs,html}', 'src/**/*.{js,mjs,cjs,vue,css}'], {cwd: template})) {
    assert.ok(
      names.includes(normalize(file)),
      `新项目缺少 ${file}，请补充 window/package.cjs 中的 projectFiles`
    )
    assert.equal(await read(file), await readFile(join(template, file), 'utf8'), `请原样复制模板源码 ${file}`)
  }
  assert.ok((await read('dist/window.js')).length > 1000)
  assert.match(await read('pnpm-lock.yaml'), /electron:/)
})

test('新项目保留项目名称，包管理器和共用依赖版本与设计器一致', async t => {
  const project = await blank(t)
  const pkg = JSON.parse(await readFile(join(project.dir, 'package.json'), 'utf8'))
  const studio = JSON.parse(await readFile(new URL('../package.json', import.meta.url), 'utf8'))
  assert.equal(pkg.productName, '独立应用')
  assert.ok(pkg.packageManager, '请在 window/package.json 中指定 packageManager')
  assert.equal(pkg.packageManager, studio.packageManager, '请同步两份 package.json 的 packageManager')
  assert.ok(pkg.dependencies?.vue && studio.dependencies?.vue, '两份清单都应声明 dependencies.vue')
  assert.ok(
    pkg.devDependencies?.electron && studio.devDependencies?.electron,
    '两份清单都应声明 devDependencies.electron'
  )
  const pins = {...studio.dependencies, ...studio.devDependencies}
  for (const [name, version] of Object.entries({...pkg.dependencies, ...pkg.devDependencies})) {
    if (Object.hasOwn(pins, name)) {
      assert.equal(version, pins[name], `请将 window/package.json 中 ${name} 的版本同步为 ${pins[name]}`)
    }
  }
})

test('从同一账本模板生成同名应用时，每份源码都有自己的持久化标识', async t => {
  const parent = await realpath(await mkdtemp(join(tmpdir(), 'ed-books-')))
  t.after(() => rm(parent, {recursive: true, force: true, maxRetries: 4}))
  const source = await initialData('ledger')
  const generate = async folder => {
    const {dir} = await createProject(join(parent, folder), '一页账本', source)
    const manifest = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'))
    assert.match(manifest.dataId, /^[\da-f-]{36}$/)
    const opened = await openProject(dir)
    assert.deepEqual(opened.design, source.design)
    assert.equal(opened.code, source.code)
    return manifest.dataId
  }
  assert.notEqual(await generate('甲'), await generate('乙'))
})

test('定义与多行手写代码原样重开，不执行源文件', async t => {
  const project = await blank(t)
  const expected = {design: project.design, code: "throw Error('仅在运行时执行')\r\n// 手写代码\r\n"}
  expected.design.window.text = '已经更新'
  assert.deepEqual(await saveProject(project, snapshot(expected)), {conflict: false})
  const loaded = await openProject(join(project.dir, 'design.json'))
  assert.deepEqual(loaded.design, expected.design)
  assert.equal(loaded.code, expected.code)
  assert.equal(loaded.dir, project.dir)
})

test('保存只保留请求时的独立设计和事件代码', async t => {
  const project = await blank(t)
  const previous = project.design
  const design = structuredClone(previous)
  design.window.text = '本次保存'
  const input = snapshot({design, code: '// 已保存\r\n'})
  const saving = saveProject(project, input)
  previous.window.text = '旧窗口已修改'
  input.json = '{}'
  input.code = '// 后续编辑'
  assert.deepEqual(await saving, {conflict: false})
  assert.deepEqual(project.design, design)
  assert.equal(project.code, '// 已保存\r\n')
  assert.equal(project.raw[0], JSON.stringify(design, null, 2) + '\n')
  assert.deepEqual(await openProject(project.dir), project)
})

test('强制保存仍校验快照类型和设计内容', async t => {
  const project = await blank(t)
  const input = snapshot(project)
  const save = changes => saveProject(project, {...input, ...changes}, true)
  await assert.rejects(save({json: project.design}), /设计文件无效/)
  await assert.rejects(save({json: '{'}), SyntaxError)
  await assert.rejects(save({json: '{}'}), /版本/)
  await assert.rejects(save({code: null}), /事件代码/)
  assert.deepEqual(await openProject(project.dir), project)
})

test('多字节事件代码允许正好 8 MB，超过一字节时保留已保存的代码', async t => {
  const project = await blank(t)
  const code = '//' + '中'.repeat((MAX_FILE_BYTES - 2) / 3)
  assert.equal(Buffer.byteLength(code), MAX_FILE_BYTES)
  const input = {...snapshot(project), code}
  assert.deepEqual(await saveProject(project, input), {conflict: false})
  await assert.rejects(saveProject(project, {...input, code: code + 'x'}, true), /8 MB/)
  assert.equal((await openProject(project.dir)).code, code)
})

test('分别检查紧凑快照和格式化设计的 UTF-8 字节上限', async t => {
  const project = await blank(t)
  const design = structuredClone(project.design)
  const available = MAX_FILE_BYTES - Buffer.byteLength(JSON.stringify(design))
  design.window.text += '中'.repeat(Math.floor(available / 3)) + 'x'.repeat(available % 3)
  const input = snapshot({design, code: project.code})
  assert.equal(Buffer.byteLength(input.json), MAX_FILE_BYTES)
  await assert.rejects(saveProject(project, input, true), /单个项目文件不能超过 8 MB/)
  design.window.text += 'x'
  await assert.rejects(saveProject(project, snapshot({design, code: project.code}), true), /设计文件无效/)
  assert.deepEqual(await openProject(project.dir), project)
})

test('外部改动导致冲突，明确覆盖后才替换，保存不遗留临时文件', async t => {
  const project = await blank(t)
  const event = join(project.dir, 'event.js')
  const expected = {design: project.design, code: '// 本地\n'}
  await writeFile(event, '// 外部\n')
  assert.deepEqual(await saveProject(project, snapshot(expected)), {conflict: true})
  assert.equal(await readFile(event, 'utf8'), '// 外部\n')
  assert.deepEqual(await saveProject(project, snapshot(expected), true), {conflict: false})
  assert.equal(await readFile(event, 'utf8'), expected.code)
  assert.ok(!(await readdir(project.dir)).some(file => file.endsWith('.tmp')))
})

test('监视项目时，设计器自身保存会被忽略，外部编辑可收到通知', async t => {
  const project = await blank(t)
  const changes = []
  const close = await watchProject(project, error => changes.push(error || '变更'))
  t.after(close)
  await saveProject(project, {...snapshot(project), code: '// 保存\n'})
  await new Promise(resolve => setTimeout(resolve, 380))
  assert.deepEqual(changes, [])
  await writeFile(join(project.dir, 'event.js'), '// 修改\n')
  for (let i = 0; !changes.length && i < 60; i++) await new Promise(resolve => setTimeout(resolve, 50))
  assert.deepEqual(changes, ['变更'])
})

test('损坏、过大和缺失的文件给出错误，不改动已有事件模块', async t => {
  const project = await blank(t)
  const design = join(project.dir, 'design.json')
  const event = join(project.dir, 'event.js')
  await assert.rejects(
    saveProject(project, {...snapshot(project), code: 'x'.repeat(MAX_FILE_BYTES + 1)}),
    /8 MB/
  )
  await writeFile(design, '{')
  await assert.rejects(openProject(project.dir), /无法解析/)
  assert.equal(await readFile(event, 'utf8'), project.code)
  await rm(design)
  await assert.rejects(saveProject(project, snapshot(project)), {code: 'ENOENT'})
  assert.equal(await readFile(event, 'utf8'), project.code)
})

test('拒绝替换为符号链接的事件文件', async t => {
  const project = await blank(t)
  const event = join(project.dir, 'event.js')
  await rm(event)
  try {
    await symlink(join(project.dir, 'api.js'), event, 'file')
  } catch (error) {
    if (process.platform === 'win32' && error.code === 'EPERM') return t.skip('本机缺少创建符号链接的权限')
    throw error
  }
  await assert.rejects(openProject(project.dir), /文件无效/)
})

test('运行环境缺失不生成空包', async t => {
  const project = await blank(t)
  await assert.rejects(packageProject(project.dir, join(project.dir, 'nothing', 'electron'), '独立应用'), {
    code: 'ENOENT'
  })
  await assert.rejects(access(join(project.dir, 'out')), {code: 'ENOENT'})
})
