import assert from 'node:assert/strict'
import {access, mkdtemp, mkdir, rm, realpath} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, resolve} from 'node:path'
import {setTimeout as pause} from 'node:timers/promises'
import {_electron as electron} from 'playwright'

export const mac = process.platform === 'darwin'
export const mod = mac ? 'Meta' : 'Control'
export const timeout = 15000

export async function screenshot(page, label) {
  if (!process.env.ED_SCREENSHOTS) return
  await mkdir(process.env.ED_SCREENSHOTS, {recursive: true})
  await page.screenshot({path: join(process.env.ED_SCREENSHOTS, label + '.png'), scale: 'css'})
}

export async function until(action, label, duration = timeout) {
  const limit = Date.now() + duration
  while (Date.now() < limit) {
    const result = await action()
    if (result) return result
    await pause(60)
  }
  throw new Error('等待超时 · ' + label)
}

export async function sandbox() {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'electron-designer-test-')))
  const projects = join(home, '独立项目')
  await mkdir(projects)
  const apps = new Set()
  const errors = []

  async function launch({binary, args = [], dialogs = true, profileName} = {}) {
    const profile = profileName ? join(home, profileName) : await mkdtemp(join(home, 'profile-'))
    if (profileName) await mkdir(profile, {recursive: true})
    const env = {...process.env, HOME: home}
    delete env.ELECTRON_RUN_AS_NODE
    const instance = await electron.launch({
      args: ['--user-data-dir=' + profile, ...(binary ? [] : [process.cwd()]), ...args],
      executablePath: binary ? resolve(binary) : undefined,
      timeout: 30000,
      colorScheme: null,
      env
    })
    apps.add(instance)
    instance.once('close', () => apps.delete(instance))
    const page = await instance.firstWindow({timeout})
    page.context().setDefaultTimeout(timeout)
    page.context().on('weberror', event => errors.push(event.error().message))
    if (dialogs) {
      // Use real Electron windows, substituting only native dialog responses in CI.
      // Never create files in the user's Documents folder.
      await instance.evaluate(({dialog}, parent) => {
        globalThis.recordedDialogs = []
        globalThis.chosenFile = ''
        dialog.showOpenDialog = async (_win, options) => ({
          canceled: false,
          filePaths: [options.properties.includes('openDirectory') ? parent : globalThis.chosenFile]
        })
        dialog.showMessageBox = async (_win, options) => {
          globalThis.recordedDialogs.push(options)
          return {response: 0}
        }
        dialog.showMessageBoxSync = () => 1
      }, projects)
    }
    return {app: instance, page}
  }
  async function cleanup() {
    for (const instance of apps) {
      await instance.evaluate(({app}) => app.exit()).catch(() => {})
      await instance.close().catch(() => {})
    }
    if (process.env.KEEP_ED_TEST) console.log('保留验收工作区', home)
    else await rm(home, {recursive: true, force: true, maxRetries: 6, retryDelay: 160})
  }
  return {home, projects, launch, cleanup, errors}
}

export async function configureProjects(page, name, kind = 'blank') {
  await page.getByTestId('new').click()
  await page.locator('[data-template=' + kind + ']').click()
  await page.getByTestId('project-name').fill(name)
  await page.locator('.folder-picker').click()
  await page.getByTestId('create-project').click()
  await page.locator('dialog').waitFor({state: 'detached'})
  assert.equal(await page.getByTestId('project-menu').innerText(), name)
}

export async function openDesign(app, page, path) {
  await app.evaluate((_electron, file) => {
    globalThis.chosenFile = file
  }, path)
  await page.getByTestId('open').click()
  await page.waitForFunction(
    dir => document.querySelector('.project-name')?.title === dir,
    path.slice(0, -'design.json'.length - 1)
  )
}

export async function drag(page, origin, target, x, y) {
  await origin.scrollIntoViewIfNeeded()
  const start = await origin.boundingBox()
  const end = await target.boundingBox()
  const scale = end.width / (await target.evaluate(node => node.offsetWidth))
  const toX = end.x + x * scale
  const toY = end.y + y * scale
  await page.mouse.move(start.x + start.width / 2, start.y + start.height / 2)
  await page.mouse.down()
  await page.mouse.move(toX - 3, toY - 2, {steps: 18})
  await page.mouse.move(toX, toY)
  await page.mouse.up()
}

export async function run(app, page) {
  const next = app.waitForEvent('window', {timeout})
  await page.getByTestId('run').click()
  const child = await next
  await child.locator('.kit-surface').waitFor()
  await page.getByTestId('run').filter({hasText: '停止'}).waitFor()
  assert.deepEqual(
    await child.evaluate(() => [typeof window.studio, typeof window.require, typeof window.process]),
    ['undefined', 'undefined', 'undefined']
  )
  return child
}

export async function stop(page, child) {
  await page.bringToFront()
  const closed = child.waitForEvent('close', {timeout})
  await page.getByTestId('run').click()
  await closed
  await page.getByTestId('run').filter({hasText: '运行'}).waitFor()
}

export async function checkPopup(app, page, name, message = '祖国 你好') {
  const count = await app.evaluate(() => globalThis.recordedDialogs.length)
  await page.locator('[data-name="' + name + '"] button').click()
  const result = await until(() => app.evaluate((_el, i) => globalThis.recordedDialogs[i], count), '中文弹窗')
  assert.equal(result.message, message)
  assert.equal(result.title, '提示')
  assert.deepEqual(result.buttons, ['确定'])
}

export async function checkStandalone(app, page, name) {
  assert.equal(await app.evaluate(({app}) => app.isPackaged), true)
  assert.equal(await page.evaluate(() => typeof window.studio), 'undefined')
  const appPath = await app.evaluate(({app}) => app.getAppPath())
  for (const file of [
    'desktop',
    'node_modules',
    'examples',
    'window',
    'package.cjs',
    'tools',
    '.agents',
    '.claude',
    'ASSISTANT.md',
    'designer.cjs',
    'files.cjs',
    'render.cjs',
    'designer.plan.json'
  ]) {
    await assert.rejects(access(join(appPath, file)), {code: 'ENOENT'})
  }
  if (name) await checkPopup(app, page, name)
}

export function executable(dir, name) {
  if (mac) return join(dir, name + '.app/Contents/MacOS', name)
  return join(dir, name + (process.platform === 'win32' ? '.exe' : ''))
}
