import {execFileSync} from 'node:child_process'
import {mkdir, mkdtemp, rename, rm, writeFile} from 'node:fs/promises'
import {products, sha256, windowsZip} from './archives.mjs'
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
const packages = products(platform, arch)
const output = resolve(destination)
await mkdir(output, {recursive: true})
const sums = []
for (const {name, folder, file} of packages) {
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
    const temp = await mkdtemp(join(output, '.build-'))
    try {
      windowsZip(join(cwd, folder), join(temp, file))
      await rename(join(temp, file), archive)
    } finally {
      await rm(temp, {recursive: true, force: true})
    }
  } else {
    const input = platform === 'darwin' ? name + '.app' : folder
    execFileSync('zip', ['-q', '-r', '-y', '-FS', archive, input], {
      ...options,
      cwd: platform === 'darwin' ? join(cwd, folder) : cwd
    })
  }
  sums.push((await sha256(archive)) + '  ' + file)
  console.log('已归档', file)
}
await writeFile(join(output, 'SHA256SUMS-' + platform + '-' + arch + '.txt'), sums.join('\n') + '\n')
