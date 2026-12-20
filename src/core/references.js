import {parseCode} from './handlers.js'

// Visit syntax nodes only. Member offsets refer to the original text including
// CRLF, so an edit never reformats the rest of the module.
export function componentReferences(code) {
  const tree = parseCode(code, false)
  const references = []
  let dynamic = false
  const imported = tree.body.some(
    n =>
      n.type === 'ImportDeclaration' &&
      n.source.value === './api.js' &&
      n.specifiers.some(
        s => s.type === 'ImportSpecifier' && s.imported.name === '组件' && s.local.name === '组件'
      )
  )
  const pending = [tree]
  while (pending.length) {
    const node = pending.pop()
    if (node.type === 'ImportDeclaration') continue
    const member =
      node.type === 'MemberExpression' && node.object?.type === 'Identifier' && node.object.name === '组件'
    if (member) {
      const prop = node.property
      const name = node.computed ? prop.value : prop.name
      if (typeof name === 'string')
        references.push({name, start: prop.start, end: prop.end, computed: node.computed})
      else dynamic = true
    }
    // A local binding, destructuring or alias may give 组件 another meaning.
    // In all such cases leave the entire source alone.
    if (node.type === 'Identifier' && node.name === '组件') dynamic = true
    for (const [key, value] of Object.entries(node)) {
      if (member && key === 'object') continue
      if (Array.isArray(value)) {
        for (const part of value) if (part?.type) pending.push(part)
      } else if (value?.type) pending.push(value)
    }
  }
  return {references, dynamic, imported}
}

export function renameReferences(code, from, to) {
  if (!code.includes('组件') || from === to) return {code, count: 0}
  let analysis
  try {
    analysis = componentReferences(code)
  } catch {
    return {code, count: 0, manual: true}
  }
  const refs = analysis.references.filter(ref => ref.name === from)
  if (analysis.dynamic || (!analysis.imported && refs.length)) return {code, count: 0, manual: true}
  if (!refs.length) return {code, count: 0}
  let offset = 0
  const parts = []
  for (const {start, end, computed} of refs.sort((a, b) => a.start - b.start)) {
    const quote = computed ? code[start] : ''
    parts.push(code.slice(offset, start), quote + to + quote)
    offset = end
  }
  parts.push(code.slice(offset))
  const renamed = parts.join('')
  parseCode(renamed, false)
  return {code: renamed, count: refs.length}
}
