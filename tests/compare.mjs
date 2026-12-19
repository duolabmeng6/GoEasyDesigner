// Both builds must be present before timing. Running them in separate processes
// prevents Vue's dependency cache or the Electron session leaking between builds.
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {mkdir, readFile, writeFile} from 'node:fs/promises'
import {join, resolve} from 'node:path'
import {parseArgs} from 'node:util'

const {values} = parseArgs({
  options: {
    baseline: {type: 'string'},
    rounds: {type: 'string', default: '5'},
    output: {type: 'string', default: 'release/performance'},
    'report-only': {type: 'boolean'}
  }
})

const folder = resolve(values.output)
if (!values['report-only']) {
  assert.ok(
    values.baseline && resolve(values.baseline) !== process.cwd(),
    '请使用 --baseline 指定另一个已构建的项目目录'
  )
  await mkdir(folder, {recursive: true})
  for (const [name, cwd] of [
    ['before', resolve(values.baseline)],
    ['after', process.cwd()]
  ]) {
    console.log(name, cwd)
    execFileSync(
      process.execPath,
      [resolve('tests/performance.mjs'), '--rounds', values.rounds, '--output', join(folder, name + '.json')],
      {cwd, stdio: 'inherit'}
    )
  }
}

const load = async name => JSON.parse(await readFile(join(folder, name + '.json'), 'utf8'))
const before = await load('before')
const after = await load('after')
assert.deepEqual(after.info, before.info, '系统、工具链与基准参数须相同')
assert.equal(before.results.length, after.results.length)
const results = before.results.map((a, i) => {
  const b = after.results[i]
  const {count, name, n} = a
  assert.deepEqual([b.count, b.name, b.n], [count, name, n], '场景或样本数不一致')
  assert.ok(b.ms.length === n && a.ms.length === n && n > 0)
  return {count, name, n, p50: [a.p50, b.p50], p95: [a.p95, b.p95]}
})
const template = await readFile(new URL('./comparison.html', import.meta.url), 'utf8')
const json = JSON.stringify({info: before.info, results}).replaceAll('<', '\\u003c')
const report = join(folder, 'report.html')
await writeFile(
  report,
  template.replace('PERFORMANCE_DATA', () => json)
)
console.log('对照报告', report)
