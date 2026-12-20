import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, readdir, rm, writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {csvText, dataFile, exportTable, openData} from '../window/data.cjs'

async function sandbox(t) {
  const root = await mkdtemp(join(tmpdir(), 'electron-data-'))
  const stores = []
  function connect(app) {
    const store = openData(dataFile(root, join(root, '项目'), app))
    stores.push(store)
    return store
  }
  t.after(async () => {
    for (const store of stores) store.close()
    await rm(root, {recursive: true, force: true, maxRetries: 4})
  })
  return {root, connect}
}

test('空白项目不创建数据库，首次读取返回空。关闭和重开后仍能读回完整 JSON', async t => {
  const {root, connect} = await sandbox(t)
  const store = connect()
  assert.deepEqual(await readdir(root), [])
  assert.throws(() => store.save('[]'), /先读取/)
  assert.equal(store.read(), null)
  const content = JSON.stringify({账目: [{金额分: 1990, 备注: '午饭 🍜'}]})
  assert.equal(store.save(content), true)
  store.close()
  const fresh = connect()
  assert.equal(fresh.read(), content)
  assert.equal(fresh.save('[]'), true)
  assert.equal(fresh.read(), '[]')
})

test('试运行按项目隔离，成品按应用标识隔离，成品移动路径不会改变存档', async t => {
  const {root, connect} = await sandbox(t)
  const studio = connect()
  assert.equal(studio.read(), null)
  studio.save('{"test":true}')
  const independent = connect('demo-1')
  assert.equal(independent.read(), null)
  independent.save('{"live":true}')
  assert.equal(connect('demo-1').read(), '{"live":true}')
  assert.equal(connect('demo-2').read(), null)
  assert.equal(studio.read(), '{"test":true}')
  assert.notEqual(dataFile(root, 'a'), dataFile(root, 'b'))
  assert.equal(dataFile(root, 'a', 'app'), dataFile(root, 'b', 'app'))
  assert.notEqual(dataFile(root, 'a'), dataFile(root, 'a', 'a'))
  assert.ok(!dataFile(root, 'a', '../../example').includes('..'))
})

test('两个窗口同时读取时拒绝过期新增和更新，保留先写入的版本', async t => {
  const {connect} = await sandbox(t)
  const a = connect()
  const b = connect()
  assert.equal(a.read(), null)
  assert.equal(b.read(), null)
  a.save('[1]')
  assert.throws(() => b.save('[2]'), /其他窗口/)
  assert.equal(b.read(), '[1]')
  assert.equal(b.save('[1,2]'), true)
  assert.throws(() => a.save('[3]'), /其他窗口/)
  assert.equal(a.read(), '[1,2]')
  a.save('[3]')
  assert.equal(b.read(), '[3]')
})

test('格式、大小或读取失败均不会覆盖已有数据', async t => {
  const {root, connect} = await sandbox(t)
  const a = connect()
  a.read()
  a.save('[1900]')
  for (const bad of ['null', '42', 'broken', 'true', null, undefined, '""']) assert.throws(() => a.save(bad))
  assert.throws(() => a.save(JSON.stringify(['汉'.repeat(3000000)])), /8 MB/)
  assert.equal(a.read(), '[1900]')
  const db = new DatabaseSync(dataFile(root, join(root, '项目')))
  try {
    db.exec("UPDATE snapshot SET payload='broken'")
    assert.throws(() => a.read(), SyntaxError)
    assert.throws(() => a.save('[]'), /先读取/)
    assert.equal(db.prepare('SELECT payload FROM snapshot').get().payload, 'broken')
  } finally {
    db.close()
  }
})

test('导出带 UTF-8 BOM 的 CSV，正确处理中文、换行、引号、公式前缀和金额', () => {
  const rows = [
    ['备注', '金额'],
    ['午餐, "测试"\n🍜', -19.09],
    ['=1+2', 0.1],
    ['  \t@账号', 0],
    ['＋1', 2]
  ]
  assert.equal(
    csvText(rows),
    '\ufeff"备注","金额"\r\n"午餐, ""测试""\n🍜",-19.09\r\n"\'=1+2",0.1\r\n"\'  \t@账号",0\r\n"\'＋1",2\r\n'
  )
  for (const bad of [null, [], [[]], [['一'], [1, 2]], [[false]], [[{}]], [[Infinity]], [[null]]])
    assert.throws(() => csvText(bad))
})

test('CSV 只能由用户选择导出位置，取消和无效扩展名不会触碰文件', async t => {
  const {root} = await sandbox(t)
  let saved
  const filePath = join(root, '明细.csv')
  const other = join(root, '其他文件.txt')
  await writeFile(other, '原文')
  const rows = [['明细'], ['小票']]
  const dialog = {
    showSaveDialog: (_win, options) => {
      assert.equal(options.defaultPath, '本月.csv')
      return saved
    }
  }
  for (const name of ['../abc', 'a/b', '路径\\名称', 'abc.exe', 'a:', 'a\0b', ' '])
    await assert.rejects(exportTable(dialog, null, rows, name), /文件名/)
  saved = {canceled: true, filePath: other}
  assert.equal(await exportTable(dialog, null, rows, '本月'), false)
  saved = {canceled: false, filePath: other}
  await assert.rejects(exportTable(dialog, null, rows, '本月.csv'), /\.csv/)
  assert.equal(await readFile(other, 'utf8'), '原文')
  saved = {canceled: false, filePath}
  assert.equal(await exportTable(dialog, null, rows, '本月'), true)
  assert.equal(await readFile(filePath, 'utf8'), csvText(rows))
  assert.deepEqual((await readdir(root)).sort(), ['其他文件.txt', '明细.csv'])
})
