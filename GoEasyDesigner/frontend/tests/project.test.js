import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {parseDesign, parentDirectory, generateAuxiliaryCode} from '../src/core/design.js'
import {ensureEventHandler, eventName} from '../src/core/events.js'
import {生成提示辅助代码} from '../src/提示语法生成器.js'

const read = path => readFileSync(new URL('../../' + path, import.meta.url), 'utf8')
const win = 'TemplateProject/window/frontend/src/win/'
const template = read(win + 'event.js')
const marker = "//Don't delete the event function flag"

test('a blank window and HelloWindow ship the exact mapping produced by Save', () => {
    for (const folder of [win, 'TemplateProject/hello/']) {
        const [root] = parseDesign(read(folder + 'design.json'))
        const source = read(folder + 'event.js')
        assert.equal(generateAuxiliaryCode(root.childComponents), read(folder + '__aux_code.js'))
        for (const item of root.childComponents) {
            if (item.event_click) assert.equal(ensureEventHandler(source, item.event_click).inserted, false)
        }
    }
})

test('the editor and the standalone project share runtime and build versions', () => {
    const app = JSON.parse(read('frontend/package.json'))
    const project = JSON.parse(read('TemplateProject/window/frontend/package.json'))
    assert.equal(project.packageManager, app.packageManager)
    const tools = {...app.dependencies, ...app.devDependencies}
    for (const [name, version] of Object.entries({...project.dependencies, ...project.devDependencies})) {
        assert.equal(tools[name], version, name)
    }
    for (const path of ['go.mod', 'TemplateProject/window/go.mod.tmpl']) {
        const mod = read(path)
        assert.ok(mod.includes('github.com/wailsapp/wails/v3 v' + tools['@wailsio/runtime']))
        assert.match(mod, /toolchain go1\.27\.5/)
    }
})

test('editing a nested design preserves custom fields, paths and quoted names', () => {
    const [root] = parseDesign('[{"childComponents":[{"name":"My Box","childComponents":[{"name":"按钮\\"1","custom":42}]}]}]')
    const code = generateAuxiliaryCode(root.childComponents)
    assert.ok(code.includes('["MyBox"]: designData[0].childComponents[0]'))
    assert.ok(code.includes('["按钮\\"1"]: designData[0].childComponents[0].childComponents[0]'))
    assert.equal(root.childComponents[0].childComponents[0].custom, 42)
    assert.equal(parentDirectory('C:\\项目\\win\\design.json'), 'C:/项目/win')
    assert.throws(() => parseDesign('[{"childComponents":[null]}]'))
    assert.throws(() => generateAuxiliaryCode([{name: 'Win'}]))
    assert.throws(() => generateAuxiliaryCode([{name: 'My Box'}, {name: 'MyBox'}]))
})

test('a second click navigates to the assignment without replacing hand-written code', () => {
    const source = template.replace(marker, '// c.按钮1被单击 = "demo"\n    ' + marker)
    const handler = ensureEventHandler(source, '按钮1被单击')
    const edited = handler.code.replace('console.log("按钮1被单击")', 'await Dialogs.Info({Message: "祖国 你好"})')
    assert.equal(handler.inserted, true)
    const existing = ensureEventHandler(edited, '按钮1被单击')
    assert.equal(existing.code, edited)
    assert.equal(existing.inserted, false)
    assert.equal(existing.offset, edited.lastIndexOf('c.按钮1被单击'))
    assert.equal(ensureEventHandler(edited, '按钮1被单').inserted, true)
})

test('non-identifier names, CRLF and both insertion markers work', () => {
    const source = template.replaceAll('\n', '\r\n').replace(marker, '//事件函数位置不要删除')
    const name = '1 hello "按钮"'
    const inserted = ensureEventHandler(source, name)
    assert.equal(inserted.target, 'c[' + JSON.stringify(name) + ']')
    assert.equal(ensureEventHandler(inserted.code, name).inserted, false)
    assert.doesNotMatch(inserted.code, /(?<!\r)\n/)
})

test('refuse missing or ambiguous markers and malformed JavaScript', () => {
    assert.throws(() => ensureEventHandler(template.replace(marker, ''), 'click'))
    assert.throws(() => ensureEventHandler(template.replace(marker, marker + '\n' + marker), 'click'))
    assert.throws(() => ensureEventHandler(template + '{', 'click'))
})

test('Chinese and English names plus pinyin completions work on nested components', async () => {
    const event = {label: '被单击', value: 'click'}
    assert.equal(eventName({name: '按钮1'}, event, true), '按钮1被单击')
    assert.equal(eventName({name: 'Button1'}, event, false), 'Button1Click')
    const words = await 生成提示辅助代码([{name: 'Win', childComponents: [{name: '按钮1', text: 'OK'}]}])
    assert.equal(words.an1.insertText, '按钮1')
    assert.equal(words.text.insertText, 'text')
})
