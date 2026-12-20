const {createHash, randomUUID} = require('node:crypto')
const {mkdirSync} = require('node:fs')
const fs = require('node:fs/promises')
const path = require('node:path')

const maximum = 8 * 1024 * 1024

function validateData(raw) {
  if (typeof raw !== 'string' || Buffer.byteLength(raw) > maximum)
    throw new Error('数据过大，请先导出整理，单次保存最多 8 MB')
  const data = JSON.parse(raw)
  if (!data || typeof data !== 'object') throw new Error('请保存一个 JSON 对象或数组')
}

// A renderer never selects a database or a path. Test runs are scoped to
// the project's real directory. Standalone builds retain their ID when moved.
function dataFile(root, directory, applicationId) {
  const key = createHash('sha256')
    .update(applicationId || directory)
    .digest('hex')
  return path.join(root, 'WindowData', applicationId ? 'apps' : 'projects', key + '.sqlite')
}

// Only a successful read or write advances this window's revision. One
// conditional SQLite statement commits the entire snapshot or changes nothing.
function openData(file) {
  let db
  let revision
  function connect() {
    if (db) return db
    const {DatabaseSync} = require('node:sqlite')
    mkdirSync(path.dirname(file), {recursive: true, mode: 0o700})
    const next = new DatabaseSync(file, {timeout: 500})
    try {
      next.exec(
        'CREATE TABLE IF NOT EXISTS snapshot (id INTEGER PRIMARY KEY CHECK (id=1), revision TEXT NOT NULL, payload TEXT NOT NULL) STRICT'
      )
    } catch (error) {
      next.close()
      throw error
    }
    db = next
    return db
  }
  return {
    read() {
      revision = undefined
      const row = connect().prepare('SELECT revision, payload FROM snapshot WHERE id=1').get()
      if (row) validateData(row.payload)
      revision = row?.revision ?? null
      return row?.payload ?? null
    },
    save(raw) {
      if (revision === undefined) throw new Error('请先读取数据，确认已有内容后再保存')
      validateData(raw)
      const next = randomUUID()
      const result =
        revision === null
          ? db.prepare('INSERT INTO snapshot VALUES (1, ?, ?) ON CONFLICT DO NOTHING').run(next, raw)
          : db
              .prepare('UPDATE snapshot SET revision=?, payload=? WHERE id=1 AND revision=?')
              .run(next, raw, revision)
      if (result.changes !== 1) throw new Error('数据已在其他窗口更改，本次没有保存。请重新读取后再操作')
      revision = next
      return true
    },
    close() {
      db?.close()
      db = undefined
      revision = undefined
    }
  }
}

function cell(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  if (typeof value !== 'string') throw new Error('表格单元格只支持文本和有限数字')
  // Quote newlines, commas and double quotes. A note starting with a
  // formula marker must open as text in a spreadsheet.
  const safe = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(value) ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function csvText(rows) {
  if (!Array.isArray(rows) || !Array.isArray(rows[0]) || !rows[0].length)
    throw new Error('请提供包含表头的二维数组')
  let size = 3
  const lines = []
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== rows[0].length) throw new Error('表格每行列数需一致')
    const line = Array.from(row, cell).join(',') + '\r\n'
    size += Buffer.byteLength(line)
    if (size > 16 * 1024 * 1024) throw new Error('导出超过 16 MB，请筛选后再导出')
    lines.push(line)
  }
  return '\ufeff' + lines.join('')
}

async function exportTable(dialog, win, rows, name) {
  if (typeof name !== 'string' || !/^[\p{L}\p{N} _-]{1,64}(\.csv)?$/iu.test(name) || !name.trim())
    throw new Error('导出文件名请使用文字、数字、空格、下划线或短横线')
  const csv = csvText(rows)
  const result = await dialog.showSaveDialog(win, {
    title: '导出表格',
    defaultPath: name.replace(/\.csv$/iu, '').trim() + '.csv',
    filters: [{name: 'CSV 表格', extensions: ['csv']}],
    properties: ['showOverwriteConfirmation', 'createDirectory', 'dontAddToRecent']
  })
  if (result.canceled || !result.filePath) return false
  if (!/\.csv$/iu.test(result.filePath)) throw new Error('请将文件保存为 .csv 格式')
  const temp = result.filePath + '.' + randomUUID() + '.tmp'
  const handle = await fs.open(temp, 'wx', 0o600)
  try {
    try {
      await handle.writeFile(csv)
      await handle.sync()
    } finally {
      await handle.close()
    }
    await fs.rename(temp, result.filePath)
  } finally {
    await fs.rm(temp, {force: true})
  }
  return true
}

module.exports = {dataFile, openData, exportTable, csvText}
