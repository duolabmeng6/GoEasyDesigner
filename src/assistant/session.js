import {reactive, markRaw, nextTick, shallowReactive, toRaw} from 'vue'
import {parsePlan, prepareChange, revision} from './changes.js'
import {skillTask} from './task.js'
import {externalReview, reviewRecord} from './merge.js'
import {samplePlan} from './recipes.js'

const unpack = ([json, code]) => ({design: JSON.parse(json), code})
export function createAssistant(s, bridge, {snapshot, save, adopt, commit}) {
  const ai = reactive({
    open: false,
    view: 'compose',
    provider: localStorage.getItem('agent') === 'claude' ? 'claude' : 'codex',
    request: '',
    includeSelection: true,
    copiedTask: null,
    agents: null,
    skills: false,
    warning: '',
    error: '',
    busy: '',
    revising: false,
    proposal: null
  })
  let session = 0
  let ticket = 0
  let updating = 0
  function reset(keepDraft = false) {
    session++
    ticket++
    updating++
    ai.open = false
    ai.busy = ''
    ai.proposal = null
    ai.revising = false
    ai.skills = false
    ai.warning = ''
    ai.error = ''
    ai.agents = null
    ai.copiedTask = null
    if (!keepDraft) {
      ai.includeSelection = true
      ai.view = 'compose'
      ai.request = ''
    }
  }

  async function refresh(clear = true) {
    if (s.busy) return
    const run = ++updating
    if (clear) ai.error = ''
    try {
      const info = await bridge.assistant()
      if (run !== updating) return
      Object.assign(ai, info)
      if (!info.agents[ai.provider] && !localStorage.getItem('agent') && ai.view === 'compose') {
        const installed = Object.keys(info.agents).find(key => info.agents[key])
        if (installed) ai.provider = installed
      }
    } catch (error) {
      if (run === updating) ai.error = error.message
    }
  }

  function toggle(force = !ai.open) {
    if (s.mode === 'preview' && force) s.setMode('design')
    if (!force) ai.copiedTask = null
    ai.open = force
    if (ai.open) refresh(false)
  }

  async function forSelection() {
    ai.view = 'compose'
    ai.includeSelection = true
    ai.revising = false
    toggle(true)
    await nextTick()
    document.querySelector('.assistant-input textarea')?.focus()
  }
  async function cancel() {
    if (ai.busy !== '生成方案') return
    const run = ++ticket
    ai.busy = '正在取消'
    try {
      await bridge.cancelGeneration()
      if (run === ticket) s.message('已取消生成')
    } catch (error) {
      if (run === ticket) ai.error = error.message
    } finally {
      if (run === ticket) ai.busy = ''
    }
  }

  function flush() {
    s.flushDrag?.()
    const focused = document.activeElement
    if (focused?.closest('.inspector')) focused.blur()
    if (s.transforming) commit()
  }

  function selected() {
    return ai.includeSelection ? s.selected : []
  }

  function current() {
    const data = snapshot()
    return {design: JSON.parse(data.json), code: data.code}
  }

  function show(item) {
    if (!item || s.modal || s.busy) return
    flush()
    s.modal = {kind: 'review', item}
  }

  async function prepare(kind, payload) {
    if (ai.busy || s.busy || s.modal) return
    flush()
    const run = ++ticket
    ai.error = ''
    ai.busy = kind === 'generate' ? '生成方案' : '检查方案'
    const draft = kind === 'generate' && ai.revising ? ai.proposal : null
    const before = current()
    const source = draft?.after ?? before
    const provider = ai.provider
    const request = ai.request.trim()
    try {
      let raw
      switch (kind) {
        case 'generate':
          if (draft && stale(draft)) throw new Error('当前项目有新的编辑，请退出调整后按最新内容生成。')
          localStorage.setItem('agent', provider)
          raw = await bridge.generate(provider, {
            snapshot: {json: JSON.stringify(source.design), code: source.code},
            ids: selected().map(n => n.id),
            request
          })
          break
        case 'read':
          raw = await bridge.readProposal()
          break
        case 'paste':
          raw = payload
          break
        default:
          raw = await samplePlan(before, kind, s.active.id)
      }
      if (run !== ticket) return
      const next = await prepareChange(source, raw)
      if (run !== ticket) return
      const title = parsePlan(raw).title || '项目修改方案'
      const record = reviewRecord(title, before, next, {kind, provider, request})
      if (!record.rows.length && !record.reordered && before.code === next.code)
        throw new Error('调整结果与原项目相同。')
      ai.proposal = markRaw(record)
      ai.revising = false
      if (kind === 'read') s.hasProposal = false
      if (ai.open && !s.modal && !s.busy && !s.transforming) show(ai.proposal)
      else s.message('方案已就绪，打开 AI 协作查看')
    } catch (error) {
      if (run === ticket) {
        ai.error = error.message
        if (!ai.open) s.message('生成未完成，请在 AI 协作中查看', true)
      }
    } finally {
      if (run === ticket) ai.busy = ''
    }
  }

  function refine() {
    if (!ai.proposal || stale(ai.proposal) || ai.busy) return
    ai.revising = true
    ai.view = 'compose'
    ai.request = ''
    ai.error = ''
    dismiss(false)
    if (!ai.open) toggle(true)
  }

  function dismiss(discard) {
    if (discard && s.modal?.item === ai.proposal) {
      ai.proposal = null
      ai.revising = false
    }
    s.finishModal(false)
  }

  function stale(item) {
    const data = snapshot()
    return data.json !== JSON.stringify(item.before.design) || data.code !== item.before.code
  }

  async function accept(item) {
    if (s.busy || s.modal?.item !== item) return
    if (s.running) throw new Error('请先停止运行，再采用更改')
    if (stale(item)) throw new Error('项目在生成期间已更改，请保留当前工作并重新生成。')
    if (item.disk) {
      if (item.conflicts.length && !item.resolution) throw new Error('请先选择冲突处理方式。')
      s.busy = '核对磁盘版本'
      try {
        const info = await bridge.reload(item.raw)
        s.external = false
        s.buildResult = null
        s.hasProposal = info.hasProposal
      } finally {
        s.busy = ''
      }
    } else if (s.external) throw new Error('磁盘上有新版本。请先核对外部改动。')
    adopt(item)
    ai.proposal = null
    ai.revising = false
    ai.error = ''
    if (!item.disk) {
      ai.request = ''
      ai.open = false
    }
    s.finishModal(true)
    s.message(
      item.disk
        ? s.dirty
          ? '已合并，请保存项目'
          : '已采用磁盘版本，可撤销'
        : '已采用方案，可撤销。保存后写入项目'
    )
  }

  async function compare() {
    if (s.busy || s.modal) return
    flush()
    const before = current()
    s.busy = '读取外部改动'
    try {
      const {base, disk: raw} = await bridge.compare()
      const disk = unpack(raw)
      const item = externalReview(unpack(base), before, disk, raw)
      s.busy = ''
      show(shallowReactive(item))
    } catch (error) {
      s.message(error.message, true)
    } finally {
      s.busy = ''
    }
  }

  async function install() {
    if (ai.busy || s.busy) return
    const id = session
    ai.error = ''
    ai.busy = '检查技能'
    s.busy = '准备项目技能'
    try {
      ai.skills = await bridge.installSkills()
      if (id === session) ai.warning = ''
      return ai.skills
    } catch (error) {
      if (id === session) ai.error = error.message
    } finally {
      ai.busy = ''
      s.busy = ''
    }
  }

  async function handoff() {
    if (ai.busy || s.busy || s.modal) return
    if (s.running) {
      ai.error = '请先停止运行'
      return
    }
    flush()
    const provider = ai.provider
    const request = ai.request.trim()
    const selection = selected()
    ai.copiedTask = null
    if (!request) return
    if (!s.dir || s.dirty || s.external) {
      if (!(await save(false, true))) return
      ai.open = true
      if (s.dirty) {
        ai.error = '保存期间有新改动，请再试一次。'
        return
      }
      ai.view = 'skills'
      ai.request = request
      await nextTick()
      await refresh()
    }
    if (!ai.skills) {
      ai.view = 'skills'
      ai.error = ai.warning || '请先添加项目技能，再复制任务。'
      return
    }
    const id = session
    ai.busy = '复制任务'
    ai.error = ''
    let text = ''
    try {
      const design = toRaw(s.design)
      const base = await revision({design, code: s.code})
      if (id !== session) return
      if (s.dirty || s.external) throw new Error('项目已有新改动，请核对后重新复制。')
      text = skillTask(provider, request, base, design, selection)
      await bridge.copyTask(text)
      if (id !== session) return
      ai.copiedTask = {text, ok: true}
      s.message('任务已复制，请在项目目录的 ' + (provider === 'codex' ? 'Codex' : 'Claude Code') + ' 中粘贴')
    } catch (error) {
      if (id !== session) return
      if (text) ai.copiedTask = {text, ok: false}
      ai.error = text ? '无法写入剪贴板，请手动复制任务。' + error.message : error.message
    } finally {
      if (id === session) ai.busy = ''
    }
  }

  return Object.assign(ai, {
    refresh,
    toggle,
    forSelection,
    reset,
    cancel,
    refine,
    prepare,
    show,
    accept,
    dismiss,
    compare,
    install,
    handoff,
    stale
  })
}
