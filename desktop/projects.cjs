const fsp = require('node:fs/promises')
const fs = require('node:fs')
const {randomUUID} = require('node:crypto')
const path = require('node:path')
const {newWindow} = require('../window/src/model.js')
const {projectFiles, assistantFiles, checkName} = require('../window/package.cjs')

const template = path.join(__dirname, '../window')
const examples = {hello: 'HelloWindow', gallery: 'ControlsGallery', ledger: 'PageLedger'}
const exampleRoot = path.join(__dirname, '../examples')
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
    const snapshot = decode(await rawFiles(path.join(exampleRoot, examples[kind])))
    if (kind === 'ledger') snapshot.artwork = kind
    return snapshot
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
      const customIcon = snapshot.artwork === 'ledger' && ['icon.png', 'icon.icns'].includes(file)
      const source = customIcon ? path.join(exampleRoot, examples.ledger) : template
      let data = index < 0 ? await fsp.readFile(path.join(source, file)) : raw[index]
      if (file === 'package.json') {
        const pkg = JSON.parse(data)
        pkg.productName = name
        pkg.dataId = randomUUID()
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

// Native directory events are fast, but some filesystems can drop the first
// event or coalesce atomic replacements. Back them up with a metadata-only
// scan. A quiet project never needs to reread its design or event source.
async function watchProject(project, notify, proposal, onFallback = () => {}) {
  const files = proposal ? [...names, proposalFile] : names
  const scan = () =>
    Promise.all(
      files.map(async name => {
        const stat = await fsp.lstat(path.join(project.dir, name), {bigint: true}).catch(() => null)
        if (!stat?.isFile()) return null
        return [stat.dev, stat.ino, stat.size, stat.mtimeNs, stat.ctimeNs].join(':')
      })
    )
  let previous = await scan()
  let watcher, timer
  let closed = false
  let version = 0

  function schedule(delay) {
    if (closed) return
    clearTimeout(timer)
    const token = ++version
    timer = setTimeout(async () => {
      const current = await scan()
      if (token !== version) return
      let error,
        conflict = false
      if (names.some((_, i) => previous[i] !== current[i])) {
        try {
          const raw = await rawFiles(project.dir)
          conflict = changed(project.raw, raw)
        } catch (cause) {
          error = cause.message
        }
      }
      if (token !== version) return
      if (conflict || error) notify(error)
      if (proposal && previous.at(-1) !== current.at(-1)) proposal(current.at(-1) !== null)
      previous = current
      if (token === version) schedule(1500)
    }, delay)
    timer.unref()
  }
  try {
    watcher = fs.watch(project.dir, {persistent: false}, (_event, filename) => {
      if (!filename || files.includes(filename)) schedule(220)
    })
    watcher.on('error', error => {
      watcher.close()
      onFallback(error)
    })
  } catch (error) {
    onFallback(error)
  }
  schedule(1500)
  return () => {
    closed = true
    version++
    clearTimeout(timer)
    watcher?.close()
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
