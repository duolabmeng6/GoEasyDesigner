// Include nested controls and keep Chinese labels searchable by pinyin initials.
export async function 生成提示辅助代码(components) {
    const {pinyin} = await import('pinyin-pro')
    const words = new Set(['组件'])
    function visit(items) {
        for (const item of items) {
            if (item.name) {
                words.add(item.name)
                for (const key of Object.keys(item)) words.add(key)
            }
            if (item.childComponents?.length) visit(item.childComponents)
        }
    }
    visit(components)
    const entries = {}
    for (const word of words) {
        const key = pinyin(word, {toneType: 'none', type: 'array', pattern: 'first'}).join('').toLowerCase()
        entries[key] = {insertText: word, label: /\p{Script=Han}/u.test(word) ? key + word : word}
    }
    return entries
}
