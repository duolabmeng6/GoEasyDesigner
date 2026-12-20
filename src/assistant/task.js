// Keep the complete selection even for long names. The saved order is stable
// for the revision we ask the agent to inspect. Never include a local path.
function scope(design, selected) {
  if (!selected.length || selected[0].id === design.window.id) return ''
  const names = selected.map(node => node.name).join('、')
  if (names.length <= 6000) return '当前选区为 ' + names + '。'
  const ids = new Set(selected.map(node => node.id))
  const ranges = []
  for (const [index, node] of design.controls.entries()) {
    if (!ids.has(node.id)) continue
    const last = ranges.at(-1)
    if (last && last.end + 1 === index) last.end = index
    else ranges.push({start: index, end: index})
  }
  const list = ranges.map(({start, end}) => (start === end ? start : start + '-' + end))
  return '选区在 design.json 的 controls 中，索引从 0 开始，区间包含两端，分别为 ' + list.join(',') + '。'
}

export function skillTask(provider, request, base, design, selected) {
  const skill = (provider === 'codex' ? '$' : '/') + 'electron-designer'
  return [
    skill + ' ' + request,
    '先执行 node designer.cjs inspect，核对 base 为 ' + base + '。若不一致，请先核对项目和版本。',
    scope(design, selected) +
      '保留手写代码，用 node designer.cjs preview plan.json 验证并用 node designer.cjs render plan.json 查看布局，再用 node designer.cjs propose plan.json 生成审阅方案。暂不写回原文件。'
  ].join('\n')
}
