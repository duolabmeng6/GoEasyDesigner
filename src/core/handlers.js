import {parse} from 'acorn'
import {isIdentifier} from '../../window/src/model.js'

export function parseCode(code, locations = true) {
  return parse(code, {ecmaVersion: 'latest', sourceType: 'module', locations})
}

export function functionsIn(code) {
  const found = new Map()
  const namedExports = []
  // CodeMirror represents CRLF with one document position. Parse that same
  // logical text, but leave the stored source unchanged.
  for (const node of parseCode(code.replaceAll('\r\n', '\n'), false).body) {
    const exported = node.type === 'ExportNamedDeclaration'
    if (exported && !node.source) namedExports.push(...node.specifiers)
    const declaration = exported ? node.declaration : node
    if (!declaration) continue
    if (declaration.type === 'FunctionDeclaration') {
      found.set(declaration.id.name, {exported, callable: true, offset: declaration.id.start})
    }
    if (declaration.type === 'VariableDeclaration') {
      for (const {id, init} of declaration.declarations) {
        if (id.type !== 'Identifier') continue
        const fn = ['ArrowFunctionExpression', 'FunctionExpression'].includes(init?.type)
        found.set(id.name, {exported: exported && fn, callable: fn, offset: id.start})
      }
    }
  }
  for (const {local, exported} of namedExports) {
    const info = found.get(local.name)
    const name = exported.name ?? exported.value
    if (info?.callable && isIdentifier(name)) found.set(name, {...info, exported: true})
  }
  return found
}

// Navigation and validation often request different handlers in the same file.
// Keep only the latest successful lookup, leaving the public parser independent.
let lastSource
let lastFunctions
export function handlerIndex(code) {
  if (lastSource !== code) {
    const next = functionsIn(code)
    lastFunctions = next
    lastSource = code
  }
  return lastFunctions
}

export function missingHandlers(design, code) {
  const found = handlerIndex(code)
  return [
    ...new Set(
      [design.window, ...design.controls]
        .flatMap(item => Object.values(item.events))
        .filter(name => !found.get(name)?.exported)
    )
  ]
}
