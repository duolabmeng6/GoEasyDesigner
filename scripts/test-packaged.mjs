import {spawnSync} from 'node:child_process'
import {join, resolve} from 'node:path'
import {executable} from '../tests/electron.mjs'

const folder = name => resolve('release', [name, process.platform, process.arch].join('-'))
const env = {
  ...process.env,
  ED_DESIGNER: executable(folder('ElectronDesigner'), 'ElectronDesigner'),
  ED_DEMO: executable(folder('HelloWindow'), 'HelloWindow'),
  ED_LEDGER: executable(folder('一页账本'), '一页账本')
}
for (const entry of ['desktop', 'editor', 'controls', 'large', 'assistant', 'storage', 'demo', 'ledger']) {
  const child = spawnSync(process.execPath, [join('tests', entry + '.mjs')], {env, stdio: 'inherit'})
  if (child.error) throw child.error
  if (child.status !== 0) process.exit(child.status ?? 1)
}
