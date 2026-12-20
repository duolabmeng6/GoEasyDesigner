const fsp = require('node:fs/promises')
const fs = require('node:fs')
const path = require('node:path')
const {newWindow} = require('../window/src/model.js')
const {projectFiles, assistantFiles, checkName} = require('../window/package.cjs')

const template = path.join(__dirname, '../window')
const examples = {hello: 'HelloWindow', gallery: 'ControlsGallery'}
const {
  names,
  proposalFile,
  readText,
  rawFiles,
  decode,
  serialize,
  changed,
  openProject,
  readSnapshot,
  saveProject
} = require('../window/files.cjs')

async function initialData(kind, name) {
  if (Object.hasOwn(examples, kind)) {
    return decode(await rawFiles(path.join(__dirname, '../examples', examples[kind])))
  }
  if (kind !== 'blank') throw new Error('请选择有效的项目模板')
  return {design: newWindow(name), code: await readText(path.join(template, 'event.js'))}
}

async function createProject(parent, name, snapshot) {
  checkName(name)
  const dir = path.join(parent, name)
  const raw = serialize(snapshot.design, snapshot.code)
  await fsp.mkdir(parent, {recursive: true})
  try {
    await fsp.mkdir(dir)
  } catch (error) {
    if (error.code === 'EEXIST') throw new Error('该文件夹已存在，请更换项目名称', {cause: error})
    throw error
  }
  try {
    // Only copy the template manifest. A developer checkout can contain caches,
    // private files and other projects that do not belong to a new application.
    for (const file of projectFiles) {
      const target = path.join(dir, file)
      await fsp.mkdir(path.dirname(target), {recursive: true})
      const index = names.indexOf(file)
      let data = index < 0 ? await fsp.readFile(path.join(template, file)) : raw[index]
      if (file === 'package.json') {
        const pkg = JSON.parse(data)
        pkg.productName = name
        data = JSON.stringify(pkg, null, 2) + '\n'
      }
      await fsp.writeFile(target, data, {flag: 'wx'})
    }
    return {dir, raw, ...decode(raw)}
  } catch (error) {
    // Never recursively remove the user's folder. It may now contain their files.
    throw new Error('项目创建未完成，已保留目录供检查。' + error.message, {cause: error})
  }
}

async function checkSkills(dir, install = false) {
  const missing = []
  for (const file of assistantFiles) {
    const parts = file.split('/')
    const data = await fsp.readFile(path.join(template, file))
    let target = dir
    for (const part of parts) {
      target = path.join(target, part)
      const info = await fsp.lstat(target).catch(error => {
        if (error.code !== 'ENOENT') throw error
      })
      if (!info) {
        missing.push({file, data})
        break
      }
      const last = target === path.join(dir, file)
      if (
        last
          ? !info.isFile() || info.size !== data.length || !(await fsp.readFile(target)).equals(data)
          : !info.isDirectory()
      )
        throw new Error('已保留不同版本或自定义的 ' + file + '。请另存项目副本后使用新技能。')
    }
  }
  if (install) {
    for (const {file, data} of missing) {
      const target = path.join(dir, file)
      await fsp.mkdir(path.dirname(target), {recursive: true})
      await fsp.writeFile(target, data, {flag: 'wx'})
    }
  }
  return missing.length === 0 || install
}

async function readProposal(project) {
  try {
    return await readText(path.join(project.dir, proposalFile))
  } catch (error) {
    if (error.code === 'ENOENT')
      throw new Error('项目目录内没有 designer.plan.json。请先让助手提交方案。', {cause: error})
    throw error
  }
}

async function hasProposal(project) {
  if (!project?.dir) return false
  try {
    const {parsePlan, revision} = require('../window/tools/engine.mjs')
    return parsePlan(await readProposal(project)).base === (await revision(project))
  } catch {
    // Ignore unrelated files and stale results when reopening. Manual import
    // still explains invalid plans without touching them.
    return false
  }
}

function watchProject(project, notify, proposal) {
  let timer
  let planTimer
  const watcher = fs.watch(project.dir, {persistent: false}, (_event, filename) => {
    if (proposal && (!filename || filename === proposalFile)) {
      clearTimeout(planTimer)
      planTimer = setTimeout(async () => {
        const exists = await fsp.lstat(path.join(project.dir, proposalFile)).then(
          stat => stat.isFile(),
          () => false
        )
        proposal(exists)
      }, 220)
    }
    if (filename && !names.includes(filename)) return
    clearTimeout(timer)
    timer = setTimeout(async () => {
      try {
        const raw = await rawFiles(project.dir)
        if (changed(project.raw, raw)) notify()
      } catch (error) {
        notify(error.message)
      }
    }, 220)
  })
  watcher.on('error', error => notify(error.message))
  return () => {
    clearTimeout(timer)
    clearTimeout(planTimer)
    watcher.close()
  }
}

module.exports = {
  checkSkills,
  readProposal,
  hasProposal,
  initialData,
  openProject,
  createProject,
  saveProject,
  readSnapshot,
  watchProject
}
