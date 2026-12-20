import assert from 'node:assert/strict'
import {join} from 'node:path'
import {access, readFile} from 'node:fs/promises'
import {sandbox, configureProjects, run, stop, openDesign} from './electron.mjs'

const test = await sandbox()
const first = '存档甲'
const second = '存档乙'
const file = join(test.home, '表格.csv')
const read = child => child.evaluate(async () => (await import('./api.js')).窗口.读取数据())
const write = (child, data) =>
  child.evaluate(async data => (await import('./api.js')).窗口.保存数据(data), data)
const table = child =>
  child.evaluate(async () => {
    const {窗口} = await import('./api.js')
    return 窗口.导出表格(
      [
        ['金额', '备注'],
        [19.9, '=10+20']
      ],
      '测试'
    )
  })
try {
  const {app, page} = await test.launch({binary: process.env.ED_DESIGNER})
  await configureProjects(page, first)
  let child = await run(app, page)
  await assert.rejects(write(child, []), /先读取/)
  assert.equal(await read(child), null)
  const book = {账目: [{金额分: 1990, 类别: '午餐'}]}
  assert.equal(await write(child, book), true)
  await stop(page, child)
  child = await run(app, page)
  assert.deepEqual(await read(child), book)
  await stop(page, child)
  await configureProjects(page, second)
  child = await run(app, page)
  assert.equal(await read(child), null)
  await write(child, ['另一份数据'])
  await stop(page, child)
  await openDesign(app, page, join(test.projects, first, 'design.json'))
  child = await run(app, page)
  assert.deepEqual(await read(child), book)
  console.log('通过  受限中文存储接口，停止和重开后保留数据，同一设计器中的不同项目隔离')
  await app.evaluate(({dialog}, path) => {
    globalThis.exportDialog = []
    dialog.showSaveDialog = async (_owner, options) => {
      globalThis.exportDialog.push(options)
      return {filePath: path, canceled: globalThis.exportDialog.length === 1}
    }
  }, file)
  assert.equal(await table(child), false)
  await assert.rejects(access(file), {code: 'ENOENT'})
  assert.equal(await table(child), true)
  assert.equal(await app.evaluate(() => globalThis.exportDialog.at(-1).defaultPath), '测试.csv')
  assert.equal(await readFile(file, 'utf8'), '\ufeff"金额","备注"\r\n19.9,"\'=10+20"\r\n')
  await stop(page, child)
  assert.deepEqual(test.errors, [])
  await app.close()
  console.log('通过  导出表格取消后不落盘，确认后得到中文 UTF-8 CSV，防止备注被当作公式')
} finally {
  await test.cleanup()
}
