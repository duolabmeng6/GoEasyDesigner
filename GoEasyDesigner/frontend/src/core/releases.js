// Both desktop editions publish to the same GitHub releases feed.
export function findWailsRelease(releases) {
    if (!Array.isArray(releases)) return null
    let latest = null
    for (const release of releases) {
        const version = release?.tag_name
        if (!/^v\d+\.\d+\.\d+$/.test(version) || release.draft || release.prerelease) continue
        if (!Array.isArray(release.assets)) continue
        const url = name => release.assets.find(asset => asset?.name === name)?.browser_download_url
        const windows = url('GoEasyDesigner.exe')
        const mac = url(`GoEasyDesigner-${version}.dmg`)
        if (!windows || !mac) continue
        if (!latest || version.localeCompare(latest.version, 'en', {numeric: true}) > 0) {
            latest = {version, windows, mac}
        }
    }
    return latest
}
