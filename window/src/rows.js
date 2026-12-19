// Each scrollable list reserves the full height while mounting a few extra
// rows above and below the viewport for focus, scrolling and partially visible rows.
export function rowRange(total, rowHeight, viewportHeight, scrollTop, overscan = 6) {
  const capacity = Math.ceil(viewportHeight / rowHeight) + 2 * overscan + 1
  const first = Math.floor(scrollTop / rowHeight) - overscan
  const start = Math.max(0, Math.min(total - capacity, first))
  const end = Math.min(total, start + capacity)
  return {start, end, before: start * rowHeight, after: (total - end) * rowHeight}
}

export function treeNodes(items) {
  const rows = items.map((text, index) => ({
    text: text.trim(),
    index,
    depth: Math.floor((text.length - text.trimStart().length) / 2),
    group: false
  }))
  for (let i = 0; i + 1 < rows.length; i++) rows[i].group = rows[i + 1].depth > rows[i].depth
  return rows
}

export function expandedRows(nodes, collapsed) {
  if (!collapsed.size) return nodes
  let hiddenBelow = Infinity
  const visible = []
  for (const row of nodes) {
    if (row.depth > hiddenBelow) continue
    hiddenBelow = row.group && collapsed.has(row.index) ? row.depth : Infinity
    visible.push(row)
  }
  return visible
}
