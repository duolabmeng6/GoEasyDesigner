import {execFileSync} from 'node:child_process'
import {globSync} from 'node:fs'

// Node provides consistent glob expansion on Windows and Unix.
const files = globSync(['**/*.go', '**/*.go.tmpl'], {exclude: ['**/node_modules/**', 'build/**', 'vendor/**']})
const unformatted = execFileSync('gofmt', ['-l', ...files], {encoding: 'utf8'})
if (unformatted) {
    console.error('Run gofmt -w on these files\n' + unformatted)
    process.exitCode = 1
}
