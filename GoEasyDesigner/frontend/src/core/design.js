// Keep user-defined properties intact. Only check the structure traversed by the
// designer. Some older controls do not have childComponents on leaf nodes.
export function parseDesign(text) {
    const data = JSON.parse(text)
    if (!Array.isArray(data) || !Array.isArray(data[0]?.childComponents)) {
        throw new Error('缺少窗口或组件列表')
    }
    function check(item) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) {
            throw new Error('组件数据无效')
        }
        if (item.childComponents != null) {
            if (!Array.isArray(item.childComponents)) throw new Error('子组件列表无效')
            item.childComponents.forEach(check)
        }
    }
    data.forEach(check)
    return data
}

export function parentDirectory(path) {
    const normalized = path.replaceAll('\\', '/')
    const end = normalized.lastIndexOf('/')
    return end < 0 ? '.' : normalized.slice(0, end)
}

// Preserve the historical mapping of "My Button" to comps.MyButton.
function componentKey(name) {
    if (!name.includes(' ')) return name
    return name.split(' ').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join('')
}

export function generateAuxiliaryCode(components) {
    const keys = new Set(['Win'])
    const entries = ['        Win: designData[0]']
    function visit(children, parent) {
        children.forEach((item, index) => {
            const path = `${parent}.childComponents[${index}]`
            if (item.name) {
                const key = componentKey(item.name)
                if (!key || keys.has(key)) throw new Error(`组件名称重复或无效，请修改“${item.name}”`)
                keys.add(key)
                // Computed keys also preserve a component literally named "__proto__".
                entries.push(`        [${JSON.stringify(key)}]: ${path}`)
            }
            if (item.childComponents?.length) visit(item.childComponents, path)
        })
    }
    visit(components, 'designData[0]')
    return `import designData from './design.json'

export default function __aux_code() {
    return {
${entries.join(',\n')}
    }
}
`
}
