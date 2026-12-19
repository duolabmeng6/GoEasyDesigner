import {parse} from 'acorn'

const identifier = /^[$_\p{ID_Start}][$_\u200C\u200D\p{ID_Continue}]*$/u
const markers = new Set(["Don't delete the event function flag", '事件函数位置不要删除'])

export function eventName(component, event, chinese) {
    const suffix = chinese ? event.label : event.value.replace(/(^|\s)(\w)/g, (_, space, char) => char.toUpperCase())
    return component.name + suffix
}

function assignmentName(node) {
    if (node?.type !== 'AssignmentExpression' || node.operator !== '=') return
    const target = node.left
    if (target.type !== 'MemberExpression' || target.object.name !== 'c') return
    return target.computed ? target.property.value : target.property.name
}

// Parse only to locate the edit. Do not reprint or reformat user code.
export function ensureEventHandler(source, name, args = '()') {
    const comments = []
    const program = parse(source, {ecmaVersion: 'latest', sourceType: 'module', onComment: comments})
    const fn = program.body.map(node => node.declaration ?? node)
        .find(node => node.type === 'FunctionDeclaration' && node.id?.name === 'BindWindowEvent')
    if (!fn) throw new Error('event.js 中缺少 BindWindowEvent 函数')

    const statements = fn.body.body
    for (const {expression} of statements) {
        if (assignmentName(expression) === name) {
            const target = source.slice(expression.left.start, expression.left.end)
            return {code: source, target, offset: expression.left.start, inserted: false}
        }
    }

    const positions = comments.filter(comment =>
        comment.type === 'Line' && markers.has(comment.value.trim()) &&
        comment.start > fn.body.start && comment.end < fn.body.end &&
        !statements.some(node => node.start <= comment.start && comment.end <= node.end)
    )
    if (positions.length !== 1) {
        throw new Error("请在 BindWindowEvent 内保留一行 //Don't delete the event function flag")
    }
    const offset = positions[0].start
    const indent = source.slice(source.lastIndexOf('\n', offset - 1) + 1, offset)
    if (indent.trim()) throw new Error('事件插入标记需要独占一行')
    const newline = source.includes('\r\n') ? '\r\n' : '\n'
    const quoted = JSON.stringify(name)
    const target = identifier.test(name) ? 'c.' + name : `c[${quoted}]`
    const handler = [
        `${target} = async function ${args} {`,
        `    console.log(${quoted})`,
        '    ',
        '}',
        '',
        ''
    ].join(newline + indent).replace(newline + indent + newline, newline + newline)
    const code = source.slice(0, offset) + handler + source.slice(offset)
    return {code, target, offset, inserted: true}
}
