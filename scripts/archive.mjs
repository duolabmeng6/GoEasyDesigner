import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {mkdir, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {parseArgs} from 'node:util'

const {
  values: {platform, arch, destination}
} = parseArgs({
  options: {
    platform: {type: 'string', default: process.platform},
    arch: {type: 'string', default: process.arch},
    destination: {type: 'string', default: 'release/archives'}
  }
})
if (!['win32', 'linux', 'darwin'].includes(platform) || !['x64', 'arm64'].includes(arch)) {
  throw new Error('未知平台或架构')
}
const output = resolve(destination)
await mkdir(output, {recursive: true})
const sums = []
for (const name of ['ElectronDesigner', 'HelloWindow', '一页账本']) {
  const folder = [name, platform, arch].join('-')
  const file = folder.replace('一页账本', 'OnePageLedger') + '.zip'
  const archive = join(output, file)
  const cwd = resolve('release')
  const options = {cwd, stdio: 'inherit'}
  if (platform === 'darwin' && process.platform === 'darwin') {
    execFileSync(
      '/usr/bin/ditto',
      ['-c', '-k', '--sequesterRsrc', '--keepParent', join(folder, name + '.app'), archive],
      options
    )
  } else if (process.platform === 'win32') {
    // Windows ships bsdtar, which selects ZIP from the filename when given -a.
    execFileSync('tar.exe', ['-a', '-cf', archive, folder], options)
  } else {
    const input = platform === 'darwin' ? name + '.app' : folder
    execFileSync('zip', ['-q', '-r', '-y', '-FS', archive, input], {
      ...options,
      cwd: platform === 'darwin' ? join(cwd, folder) : cwd
    })
  }
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(archive)) hash.update(chunk)
  sums.push(hash.digest('hex') + '  ' + file)
  console.log('已归档', file)
}
await writeFile(join(output, 'SHA256SUMS-' + platform + '-' + arch + '.txt'), sums.join('\n') + '\n')
