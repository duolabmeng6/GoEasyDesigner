import test from 'node:test'
import assert from 'node:assert/strict'
import {access, glob, mkdtemp, readFile, readdir, rm, symlink, writeFile, realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, normalize, relative} from 'node:path'
import {createProject, openProject, saveProject, watchProject, initialData} from '../desktop/projects.cjs'
import {checkName, projectFiles, packageProject} from '../window/package.cjs'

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

test('定义与多行手写代码原样重开，不执行源文件', async t => {
  const project = await blank(t)
  const expected = {design: project.design, code: "throw Error('仅在运行时执行')\r\n// 手写代码\r\n"}
  expected.design.window.text = '已经更新'
  assert.deepEqual(await saveProject(project, expected), {conflict: false})
  const loaded = await openProject(join(project.dir, 'design.json'))
  assert.deepEqual(loaded.design, expected.design)
  assert.equal(loaded.code, expected.code)
  assert.equal(loaded.dir, project.dir)
})

test('外部改动导致冲突，明确覆盖后才替换，保存不遗留临时文件', async t => {
  const project = await blank(t)
  const event = join(project.dir, 'event.js')
  const expected = {design: project.design, code: '// 本地\n'}
  await writeFile(event, '// 外部\n')
  assert.deepEqual(await saveProject(project, expected), {conflict: true})
  assert.equal(await readFile(event, 'utf8'), '// 外部\n')
  assert.deepEqual(await saveProject(project, expected, true), {conflict: false})
  assert.equal(await readFile(event, 'utf8'), expected.code)
  assert.ok(!(await readdir(project.dir)).some(file => file.endsWith('.tmp')))
})

test('监视项目时，设计器自身保存会被忽略，外部编辑可收到通知', async t => {
  const project = await blank(t)
  const changes = []
  const close = watchProject(project, error => changes.push(error || '变更'))
  t.after(close)
  await saveProject(project, {design: project.design, code: '// 保存\n'})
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
    saveProject(project, {design: project.design, code: 'x'.repeat(8 * 1024 * 1024 + 1)}),
    /8 MB/
  )
  await writeFile(design, '{')
  await assert.rejects(openProject(project.dir), /无法解析/)
  assert.equal(await readFile(event, 'utf8'), project.code)
  await rm(design)
  await assert.rejects(saveProject(project, project), {code: 'ENOENT'})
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
