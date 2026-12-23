import assert from 'node:assert/strict'
import test from 'node:test'
import {findWailsRelease} from '../src/core/releases.js'

function release(tag_name, props = {}) {
    const assets = ['GoEasyDesigner.exe', `GoEasyDesigner-${tag_name}.dmg`].map(name => ({
        name, browser_download_url: `https://example.test/${tag_name}/${name}`
    }))
    return {tag_name, assets, ...props}
}

test('Wails downloads stay on the newest complete Wails release when both editions are published', () => {
    const data = [
        release('electron-v1.0.0'), release('v4.0.0', {draft: true}), release('v3.0.0', {prerelease: true}),
        release('v2.1.0-rc.1'), release('v2.0.1', {assets: []}), release('v0.9.0'), release('v0.10.0')
    ]
    assert.deepEqual(findWailsRelease(data), {
        version: 'v0.10.0',
        windows: 'https://example.test/v0.10.0/GoEasyDesigner.exe',
        mac: 'https://example.test/v0.10.0/GoEasyDesigner-v0.10.0.dmg'
    })
    for (const invalid of [null, [], [null], {}, data.slice(0, 5)]) assert.equal(findWailsRelease(invalid), null)
})
