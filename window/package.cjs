// Make a portable, native application without installing dependencies in the
// user's project. Only copy the host runtime, never the designer's resources/app.
const fs = process.versions.electron ? require('original-fs') : require('node:fs')
const fsp = fs.promises
const path = require('node:path')
const run = require('node:util').promisify(require('node:child_process').execFile)

const appFiles = [
  'main.cjs',
  'host.cjs',
  'data.cjs',
  'preload.cjs',
  'index.html',
  'entry.js',
  'api.js',
  'design.json',
  'event.js',
  'src/model.js',
  'dist/window.js',
  'dist/window.css',
  'dist/THIRD_PARTY.md',
  'LICENSE.ElectronDesigner',
  'icon.png'
]
const assistantFiles = [
  'files.cjs',
  'designer.cjs',
  'render.cjs',
  'tools/preview.js',
  'tools/preview.css',
  'tools/PREVIEW-LICENSES.md',
  'tools/engine.mjs',
  'tools/THIRD_PARTY.md',
  'ASSISTANT.md',
  '.agents/skills/electron-designer/SKILL.md',
  '.claude/skills/electron-designer/SKILL.md'
]
const projectFiles = [
  ...appFiles,
  'package.cjs',
  '.gitignore',
  ...assistantFiles,
  'package.json',
  'pnpm-lock.yaml',
  'vite.config.js',
  'README.md',
  'icon.icns',
  'src/KitSurface.vue',
  'src/KitNode.vue',
  'src/keyboard.js',
  'src/DataRows.vue',
  'src/TableRow.vue',
  'src/rows.js',
  'src/Landscape.vue',
  'src/controls.css',
  'src/runtime.css',
  'src/runtime.js'
]

function checkName(value) {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.trim() !== value ||
    value.length > 64 ||
    /[<>:"/\\|?*\p{Cc}]/u.test(value) ||
    value.startsWith('.') ||
    value.endsWith('.') ||
    /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(value)
  ) {
    throw new Error('请使用有效的项目名，最多 64 个字符，不含路径或特殊符号')
  }
  return value
}

async function copyApplication(dir, dest, name) {
  for (const file of appFiles) {
    const source = path.join(dir, file)
    const target = path.join(dest, file)
    const info = await fsp.lstat(source).catch(error => {
      if (file === 'data.cjs' && error.code === 'ENOENT') return null
      throw error
    })
    if (!info) {
      // Early ElectronDesigner projects shipped without a data module.
      const host = await fsp.readFile(path.join(dest, 'host.cjs'), 'utf8')
      if (!host.includes('./data.cjs')) continue
      throw new Error('项目缺少 data.cjs，请从同版本的模板恢复')
    }
    if (!info.isFile()) throw new Error('项目文件无效 ' + file)
    await fsp.mkdir(path.dirname(target), {recursive: true})
    await fsp.copyFile(source, target, fs.constants.COPYFILE_EXCL)
  }
  const sourcePackage = path.join(dir, 'package.json')
  const meta = await fsp.lstat(sourcePackage)
  if (!meta.isFile() || meta.size > 1024 * 1024) throw new Error('项目文件无效 package.json')
  const {dataId} = JSON.parse(await fsp.readFile(sourcePackage, 'utf8'))
  if (dataId !== undefined && (typeof dataId !== 'string' || !/^[a-z0-9-]{1,80}$/iu.test(dataId)))
    throw new Error('项目数据标识无效，请检查 package.json')
  const manifest = {
    dataId,
    name: 'window-' + Buffer.from(name).toString('hex'),
    productName: name,
    version: '1.0.0',
    main: 'main.cjs',
    type: 'module',
    private: true
  }
  await fsp.writeFile(path.join(dest, 'package.json'), JSON.stringify(manifest, null, 2) + '\n', {flag: 'wx'})
}

const runtimeFiles = new Set([
  'LICENSE',
  'LICENSES.chromium.html',
  'version',
  'icudtl.dat',
  'vk_swiftshader_icd.json',
  'snapshot_blob.bin',
  'v8_context_snapshot.bin',
  'chrome_100_percent.pak',
  'chrome_200_percent.pak',
  'resources.pak',
  'chrome-sandbox',
  'chrome_crashpad_handler',
  'libffmpeg.so',
  'libvk_swiftshader.so',
  'libvulkan.so.1',
  'ffmpeg.dll',
  'vk_swiftshader.dll',
  'vulkan-1.dll',
  'electron_wer.dll',
  'dxcompiler.dll',
  'dxil.dll',
  'd3dcompiler_47.dll'
])

function runtimeFilter(root, resources, executable, file) {
  if (file === root) return true
  const relative = path.relative(resources, file)
  if (/^(default_app\.asar|app(\.asar(\.unpacked)?)?)(\/|\\|$)/.test(relative)) return false
  // A portable installation may share its parent directory with personal files.
  if (process.platform === 'darwin') return path.relative(root, file).split(path.sep)[0] === 'Contents'
  const local = path.relative(root, file)
  if (local === path.basename(executable) || runtimeFiles.has(local)) return true
  return /^locales([/\\][\w-]+\.pak)?$/.test(local)
}

async function renameMacExecutable(bundle, oldName, name, id, displayName) {
  const macos = path.join(bundle, 'Contents', 'MacOS')
  const plist = path.join(bundle, 'Contents', 'Info.plist')
  if (name !== oldName) await fsp.rename(path.join(macos, oldName), path.join(macos, name))
  for (const [key, value] of Object.entries({
    CFBundleExecutable: name,
    CFBundleName: displayName,
    CFBundleDisplayName: displayName,
    CFBundleIdentifier: id
  })) {
    await run('/usr/bin/plutil', ['-replace', key, '-string', value, plist])
  }
}

async function editMacBundle(bundle, name, oldName, dir) {
  const id = 'app.electrondesigner.window.w' + Buffer.from(name).toString('hex').slice(0, 48)
  await renameMacExecutable(bundle, oldName, name, id, name)
  // Chromium locates its child processes by the executable name of the parent.
  const frameworks = path.join(bundle, 'Contents', 'Frameworks')
  for (const entry of await fsp.readdir(frameworks)) {
    if (!entry.startsWith(oldName + ' Helper') || !entry.endsWith('.app')) continue
    const previous = entry.slice(0, -4)
    const next = name + previous.slice(oldName.length)
    const source = path.join(frameworks, entry)
    await renameMacExecutable(source, previous, next, id + '.helper', name)
    if (next !== previous) await fsp.rename(source, path.join(frameworks, next + '.app'))
  }
  await fsp.copyFile(path.join(dir, 'icon.icns'), path.join(bundle, 'Contents/Resources/electron.icns'))
  await run('/usr/bin/codesign', ['--force', '--deep', '--sign', '-', '--timestamp=none', bundle])
  await run('/usr/bin/codesign', ['--verify', '--deep', '--strict', bundle])
}

async function packageProject(dir, electronPath, name, report = () => {}) {
  checkName(name)
  const mac = process.platform === 'darwin'
  const win = process.platform === 'win32'
  const source = mac ? path.resolve(electronPath, '../../..') : path.dirname(electronPath)
  const resources = mac ? 'Contents/Resources' : 'resources'
  const resourceDir = path.join(source, resources)
  await fsp.access(resourceDir)
  await fsp.access(electronPath)
  const base = path.join(dir, 'out')
  await fsp.mkdir(base, {recursive: true})
  const output = await fsp.mkdtemp(path.join(base, `${name}-${process.platform}-${process.arch}-`))
  const bundle = mac ? path.join(output, name + '.app') : output
  const binary = mac ? bundle : path.join(bundle, name + (win ? '.exe' : ''))
  try {
    report('正在复制 Electron 运行环境')
    await fsp.cp(source, bundle, {
      recursive: true,
      verbatimSymlinks: true,
      mode: fs.constants.COPYFILE_FICLONE,
      filter: file => runtimeFilter(source, resourceDir, electronPath, file)
    })
    report('正在写入界面和事件代码')
    await copyApplication(dir, path.join(bundle, resources, 'app'), name)
    if (mac) {
      report('正在为本机签名')
      await editMacBundle(bundle, name, path.basename(electronPath), dir)
    } else {
      const original = path.join(bundle, path.basename(electronPath))
      if (original !== binary) await fsp.rename(original, binary)
    }
    return {output, binary}
  } catch (error) {
    // The staging directory was created above with mkdtemp and is unique to this run.
    await fsp.rm(output, {recursive: true, force: true}).catch(() => {})
    throw error
  }
}

module.exports = {appFiles, assistantFiles, projectFiles, checkName, packageProject}
if (require.main === module) {
  const electron = require('electron')
  const name = require('./package.json').productName
  packageProject(__dirname, electron, name, console.log)
    .then(({binary}) => console.log(binary))
    .catch(error => {
      console.error(error.message)
      process.exitCode = 1
    })
}
