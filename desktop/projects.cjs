const fsp = require('node:fs/promises')
const fs = require('node:fs')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {validateDesign, newWindow} = require('../window/src/model.js')
const {projectFiles, checkName} = require('../window/package.cjs')

const template = path.join(__dirname, '../window')
const examples = {hello: 'HelloWindow', gallery: 'ControlsGallery'}
const names = ['design.json', 'event.js']
const MAX_FILE_BYTES = 8 * 1024 * 1024

function exceedsFileLimit(text) {
  // Each UTF-16 code unit needs at most three UTF-8 bytes. A surrogate pair uses four in total.
  return text.length * 3 > MAX_FILE_BYTES && Buffer.byteLength(text) > MAX_FILE_BYTES
}

function serialize(design, code) {
  validateDesign(design)
  if (typeof code !== 'string') throw new Error('事件代码必须为文本')
  const data = [JSON.stringify(design, null, 2) + '\n', code]
  if (data.some(exceedsFileLimit)) throw new Error('单个项目文件不能超过 8 MB')
  return data
}

async function readText(file) {
  const info = await fsp.lstat(file)
  if (!info.isFile() || info.size > MAX_FILE_BYTES)
    throw new Error('文件无效或超过 8 MB，' + path.basename(file))
  return fsp.readFile(file, 'utf8')
}

async function rawFiles(dir) {
  return Promise.all(names.map(name => readText(path.join(dir, name))))
}

function decode(raw) {
  let design
  try {
    design = JSON.parse(raw[0])
  } catch {
    throw new Error('无法解析 design.json，请检查 JSON 格式')
  }
  return {design: validateDesign(design), code: raw[1]}
}

async function openProject(input) {
  const selected = await fsp.realpath(input)
  const dir = (await fsp.stat(selected)).isDirectory() ? selected : path.dirname(selected)
  const raw = await rawFiles(dir)
  return {dir, raw, ...decode(raw)}
}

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

const changed = (left, right) => left.some((value, i) => value !== right[i])

function readSnapshot({json, code}) {
  if (typeof json !== 'string' || exceedsFileLimit(json)) throw new Error('设计文件无效或超过 8 MB')
  return {design: JSON.parse(json), code}
}

async function saveProject(project, snapshot, force = false) {
  // Parsing the IPC string already gives this process a private snapshot.
  const {design, code} = readSnapshot(snapshot)
  const raw = serialize(design, code)
  const current = await rawFiles(project.dir)
  if (!force && changed(project.raw, current)) return {conflict: true}
  const staged = []
  const replaced = []
  try {
    for (const [index, name] of names.entries()) {
      if (current[index] === raw[index]) continue
      const target = path.join(project.dir, name)
      const temp = target + '.' + randomUUID() + '.tmp'
      await fsp.writeFile(temp, raw[index], {flag: 'wx'})
      staged.push({target, temp, index})
    }
    if (changed(current, await rawFiles(project.dir))) return {conflict: true}
    for (const file of staged) {
      await fsp.rename(file.temp, file.target)
      replaced.push(file)
    }
  } catch (error) {
    for (const {target, index} of replaced) {
      if ((await readText(target)) === raw[index]) await fsp.writeFile(target, current[index])
    }
    throw error
  } finally {
    await Promise.all(staged.map(file => fsp.rm(file.temp, {force: true})))
  }
  Object.assign(project, {raw, design, code})
  return {conflict: false}
}

function watchProject(project, notify) {
  let timer
  const watcher = fs.watch(project.dir, {persistent: false}, (_event, filename) => {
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
    watcher.close()
  }
}

module.exports = {initialData, openProject, createProject, saveProject, readSnapshot, watchProject}
