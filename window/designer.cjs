const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {render} = require('./render.cjs')
const {openProject, saveProject, readText, rawFiles, changed, names, proposalFile} = require('./files.cjs')
const {
  catalog,
  revision,
  checkProject,
  prepareChange,
  compareControls,
  layoutWarnings,
  parsePlan
} = require('./tools/engine.mjs')

async function input(file) {
  if (file && file !== '-') return readText(path.resolve(file))
  if (process.stdin.isTTY) throw new Error('请传入方案文件，或从标准输入提供 JSON')
  let size = 0
  const parts = []
  for await (const part of process.stdin) {
    size += part.length
    if (size > 8 * 1024 * 1024) throw new Error('方案超过 8 MB')
    parts.push(part)
  }
  return Buffer.concat(parts).toString('utf8')
}

function summary({design, code}) {
  const nodes = [design.window, ...design.controls]
  return {
    warnings: layoutWarnings(design),
    controls: design.controls.length,
    bindings: nodes.reduce((n, node) => n + Object.keys(node.events).length, 0),
    lines: code.split('\n').length
  }
}

async function publish(project, raw) {
  const file = path.join(project.dir, proposalFile)
  const tmp = file + '.' + randomUUID() + '.tmp'
  // Only replace a previous proposal, never an unrelated file with the same name.
  try {
    parsePlan(await readText(file))
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }
  try {
    await fs.writeFile(tmp, raw, {flag: 'wx'})
    if (changed(project.raw, await rawFiles(project.dir))) throw new Error('项目已变化，请重新读取')
    await fs.rename(tmp, file)
  } finally {
    await fs.rm(tmp, {force: true})
  }
}

async function apply(project, next) {
  const backup = await fs.mkdtemp(path.join(project.dir, '.designer-backup-'))
  for (const [index, name] of names.entries()) {
    await fs.writeFile(path.join(backup, name), project.raw[index], {flag: 'wx', mode: 0o600})
  }
  const result = await saveProject(project, {json: JSON.stringify(next.design), code: next.code})
  if (result.conflict) throw new Error('磁盘内容已变更，未应用方案。请重新 inspect')
  const readback = await openProject(project.dir)
  if (changed(project.raw, readback.raw)) throw new Error('保存后内容又发生变化，请核对 ' + backup)
  checkProject(readback)
  return path.basename(backup)
}

async function main(command, file) {
  if (command === 'catalog') return catalog(file)
  if (!['inspect', 'check', 'render', 'preview', 'propose', 'apply'].includes(command)) {
    return {
      usage:
        'node designer.cjs inspect | catalog [type] | check | render [plan.json|-] | preview|propose|apply [plan.json|-]'
    }
  }
  const project = await openProject(__dirname)
  const base = await revision(project)
  if (command === 'inspect') {
    const {window, controls} = project.design
    const byId = new Map([window, ...controls].map(n => [n.id, n.name]))
    return {
      base,
      ...summary(project),
      window,
      items: controls.map(({id, name, type, parent, page, x, y, width, height, events, text}) => ({
        id,
        name,
        type,
        parent: byId.get(parent),
        page,
        x,
        y,
        width,
        height,
        events,
        text: text?.slice(0, 100)
      }))
    }
  }
  if (command === 'check') {
    checkProject(project)
    return {valid: true, base, ...summary(project)}
  }
  if (command === 'render') {
    const current = file ? await prepareChange(project, await input(file)) : project
    const name = await render(project.dir, current.design)
    return {base, preview: name, eventsEnabled: false, ...summary(current)}
  }
  const raw = await input(file)
  const next = await prepareChange(project, raw)
  const rows = compareControls(project.design, next.design)
  const response = {
    base,
    ...summary(next),
    changes: rows.map(({kind, node, keys}) => ({kind, name: node.name, keys})),
    eventCodeChanged: next.code !== project.code
  }
  if (command === 'propose') {
    await publish(project, raw)
    response.proposal = proposalFile
  }
  if (command === 'apply') {
    response.backup = await apply(project, next)
    response.saved = await revision(next)
  }
  return response
}

main(...process.argv.slice(2))
  .then(data => console.log(JSON.stringify(data, null, 2)))
  .catch(error => {
    console.error(JSON.stringify({error: error.message}))
    process.exitCode = 1
  })
