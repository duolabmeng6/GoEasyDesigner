// Optional artwork rebuild. Packaging uses the checked-in PNG, ICNS and ICO files.
import {execFileSync} from 'node:child_process'
import {mkdtemp, readFile, rm, writeFile, copyFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

function chunk(type, bytes) {
  const header = Buffer.alloc(8)
  header.write(type, 'ascii')
  header.writeUInt32BE(bytes.length + 8, 4)
  return Buffer.concat([header, bytes])
}

const sizes = [
  ['icp4', 16],
  ['icp5', 32],
  ['icp6', 64],
  ['ic07', 128],
  ['ic08', 256],
  ['ic09', 512],
  ['ic10', 1024]
]
const temp = await mkdtemp(join(tmpdir(), 'ed-icons-'))
try {
  for (const asset of ['icon', 'window']) {
    const blocks = []
    const input = 'assets/' + asset + '.svg'
    const destination = asset === 'icon' ? 'assets/icon' : 'window/icon'
    for (const [type, width] of sizes) {
      const file = join(temp, String(width) + '.png')
      execFileSync('inkscape', [input, '-w', String(width), '-o', file])
      blocks.push(chunk(type, await readFile(file)))
      if (width === 256) await copyFile(file, destination + '.png')
    }
    await writeFile(destination + '.icns', chunk('icns', Buffer.concat(blocks)))
    execFileSync('convert', [
      join(temp, '1024.png'),
      '-define',
      'icon:auto-resize=256,128,64,48,32,24,16',
      'assets/' + asset + '.ico'
    ])
  }
} finally {
  await rm(temp, {recursive: true, force: true})
}
