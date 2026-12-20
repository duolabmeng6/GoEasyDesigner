const fsp = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {validateDesign} = require('./src/model.js')

const proposalFile = 'designer.plan.json'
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

module.exports = {
  proposalFile,
  names,
  readText,
  rawFiles,
  decode,
  serialize,
  changed,
  openProject,
  readSnapshot,
  saveProject
}
