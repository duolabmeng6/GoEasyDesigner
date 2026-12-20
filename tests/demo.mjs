import assert from 'node:assert/strict'
import {sandbox, checkStandalone, screenshot} from './electron.mjs'

const test = await sandbox()
try {
  if (!process.env.ED_DEMO) throw new Error('请通过 pnpm run test:packaged 指定独立示例')
  const {app, page} = await test.launch({binary: process.env.ED_DEMO})
  await page.getByText('已发送 0 次', {exact: true}).waitFor()
  await screenshot(page, 'hello')
  await checkStandalone(app, page, '发送按钮')
  await page.getByText('已发送 1 次', {exact: true}).waitFor()
  await page.getByRole('switch').click()
  const entry = page.getByRole('textbox')
  await entry.fill('欢迎')
  await entry.dispatchEvent('keydown', {key: 'Enter', isComposing: true})
  await entry.dispatchEvent('keydown', {key: 'Enter', keyCode: 229})
  await page.evaluate(
    () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
  )
  assert.equal(await page.locator('[data-name="次数标签"]').innerText(), '已发送 1 次')
  await entry.press('Enter')
  await page.getByText('已发送 2 次', {exact: true}).waitFor()
  assert.equal(await app.evaluate(() => globalThis.recordedDialogs.length), 1)
  assert.deepEqual(test.errors, [])
  console.log('通过  独立 HelloWindow 整包、中文事件、开关和计数')
  await app.close()
} finally {
  await test.cleanup()
}
