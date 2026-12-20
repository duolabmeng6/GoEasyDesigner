import {execFileSync, spawnSync} from 'node:child_process'
import {mkdtemp, readFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {parseArgs} from 'node:util'
import {executable} from '../tests/electron.mjs'
import {products, sha256, windowsZip} from './archives.mjs'

const {platform, arch} = process
const {
  values: {archives}
} = parseArgs({options: {archives: {type: 'string'}}})

async function unpack(input, temp, file) {
  const source = join(input, file)
  const manifest = await readFile(join(input, 'SHA256SUMS-' + platform + '-' + arch + '.txt'), 'utf8')
  const actual = await sha256(source)
  if (!manifest.split(/\r?\n/).includes(actual + '  ' + file)) throw new Error('ZIP 校验失败 ' + file)
  if (platform === 'win32') windowsZip(source, temp, true)
  else if (platform === 'darwin') execFileSync('/usr/bin/ditto', ['-x', '-k', source, temp])
  else execFileSync('unzip', ['-q', source, '-d', temp])
  console.log('已校验并解压', file)
}

const temp = archives ? await mkdtemp(join(tmpdir(), 'ed-zip-')) : null
try {
  const env = {...process.env}
  for (const {key, name, folder, file} of products(platform, arch)) {
    if (temp) await unpack(resolve(archives), temp, file)
    const root = temp && platform === 'darwin' ? temp : resolve(temp || 'release', folder)
    env[key] = executable(root, name)
  }
  for (const entry of ['desktop', 'editor', 'controls', 'large', 'assistant', 'storage', 'demo', 'ledger']) {
    const child = spawnSync(process.execPath, [join('tests', entry + '.mjs')], {env, stdio: 'inherit'})
    if (child.error) throw child.error
    if (child.status !== 0) {
      process.exitCode = child.status ?? 1
      break
    }
  }
} finally {
  if (temp) await rm(temp, {recursive: true, force: true, maxRetries: 8, retryDelay: 200})
}
