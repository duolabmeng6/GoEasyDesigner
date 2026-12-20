const fs = require('node:fs/promises')
const path = require('node:path')
const {createHash, randomUUID} = require('node:crypto')

// Produce one offline artifact. The renderer has no application entry point,
// IPC, or access to project code. Escape data before inserting it into HTML.
async function render(dir, design) {
  const [script, style, licenses] = await Promise.all(
    ['preview.js', 'preview.css', 'PREVIEW-LICENSES.md'].map(file =>
      fs.readFile(path.join(__dirname, 'tools', file), 'utf8')
    )
  )
  const js = script.replaceAll('\r\n', '\n').replace(/<\/script/gi, '<\\/script')
  const hash = createHash('sha256').update(js).digest('base64')
  const data = JSON.stringify(design).replaceAll('<', '\\u003c')
  const html = [
    '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'">`,
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>界面预览</title>',
    '<style>' + style.replace(/<\/style/gi, '<\\/style') + '</style></head>',
    '<body><div id="app"></div>',
    '<script type="application/json" id="design">' + data + '</script>',
    '<script>' + js + '</script>',
    '<template id="licenses">' + licenses.replaceAll('&', '&amp;').replaceAll('<', '&lt;') + '</template>',
    '</body></html>'
  ].join('\n')
  const name = 'designer-preview-' + randomUUID().slice(0, 12) + '.html'
  await fs.writeFile(path.join(dir, name), html, {flag: 'wx', mode: 0o600})
  return name
}
module.exports = {render}
