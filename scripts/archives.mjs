import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {createReadStream} from 'node:fs'
import {join} from 'node:path'

export function products(platform, arch) {
  if (!['win32', 'linux', 'darwin'].includes(platform) || !['x64', 'arm64'].includes(arch)) {
    throw new Error('未知平台或架构')
  }
  const suffix = '-' + platform + '-' + arch
  return [
    ['ED_DESIGNER', 'ElectronDesigner'],
    ['ED_DEMO', 'HelloWindow'],
    ['ED_LEDGER', '一页账本', 'OnePageLedger']
  ].map(([key, name, slug = name]) => ({key, name, folder: name + suffix, file: slug + suffix + '.zip'}))
}

export async function sha256(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) hash.update(chunk)
  return hash.digest('hex')
}

// Windows tar.exe can crash on a Chinese directory. Pass paths as Unicode
// environment values, never as PowerShell source. ZipFile includes dotfiles.
export function windowsZip(source, target, extract = false) {
  const operation = extract
    ? '[IO.Compression.ZipFile]::ExtractToDirectory($env:ED_INPUT, $env:ED_OUTPUT, [Text.Encoding]::UTF8)'
    : '[IO.Compression.ZipFile]::CreateFromDirectory($env:ED_INPUT, $env:ED_OUTPUT, [IO.Compression.CompressionLevel]::Optimal, $true, [Text.Encoding]::UTF8)'
  const script = [
    "$ErrorActionPreference = 'Stop'",
    'Add-Type -AssemblyName System.IO.Compression.FileSystem',
    "[AppContext]::SetSwitch('Switch.System.IO.Compression.ZipFile.UseBackslash', $false)",
    operation
  ].join('\n')
  const shell = join(process.env.SystemRoot, 'System32/WindowsPowerShell/v1.0/powershell.exe')
  execFileSync(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', script], {
    env: {...process.env, ED_INPUT: source, ED_OUTPUT: target},
    stdio: 'inherit'
  })
}
