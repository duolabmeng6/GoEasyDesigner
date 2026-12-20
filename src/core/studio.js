import {computed, nextTick, reactive, shallowRef, toRaw, watch} from 'vue'
import {
  ROOT,
  controls,
  newWindow,
  indexDesign,
  copy,
  children,
  subtreeIds,
  isIdentifier,
  clamp
} from '../../window/src/model.js'
import {isComposing} from '../../window/src/keyboard.js'
import {ensureHandler, missingHandlers} from './events.js'
import {renameReferences} from './references.js'
import {createAssistant} from '../assistant/session.js'
import {addControl, setFrame, changeParent, reorder, collect, paste, snapshotHistory} from './editing.js'

export const studioKey = Symbol('studio')
export const themes = {system: '跟随系统', light: '浅色', dark: '深色'}
export const modes = {design: '设计', code: '代码', preview: '预览'}

export function createStudio(bridge) {
  const s = reactive({
    platform: bridge.platform,
    theme: localStorage.getItem('appearance') || 'system',
    ready: false,
    transforming: false,
    flushDrag: null,
    busy: '',
    running: false,
    modal: null,
    status: null,
    logs: [],
    logOpen: false,
    name: '',
    dir: '',
    recents: [],
    parent: '',
    buildResult: null,
    external: false,
    hasProposal: false,
    mode: 'design',
    sidebar: 'library',
    inspector: 'properties',
    leftOpen: true,
    rightOpen: true,
    design: newWindow(),
    preview: null,
    ids: [ROOT],
    code: '',
    zoom: 1,
    fit: true,
    grid: true,
    snap: true,
    canUndo: false,
    canRedo: false,
    codeFocus: null,
    revision: 0
  })
  let history
  let clipboard = []
  let messageTimer
  let unsubscribe
  let pending
  const savedCode = shallowRef('')
  const designDirty = shallowRef(false)
  const tree = computed(() => indexDesign(s.design))
  const get = id => tree.value.byId.get(id)
  s.tree = tree
  s.selected = computed(() => s.ids.map(get).filter(Boolean))
  s.active = computed(() => s.selected.at(-1) || s.design.window)
  // History owns the last committed document. A pointer gesture marks it dirty
  // immediately, then commits once on release, including a return to the origin.
  s.dirty = computed(() => s.ready && (s.transforming || savedCode.value !== s.code || designDirty.value))
  s.isMac = s.platform === 'darwin'

  function log(text, error = false) {
    s.logs.push({text, time: new Date().toLocaleTimeString('zh-CN', {hour12: false}), error})
    if (s.logs.length > 200) s.logs.shift()
  }
  function message(text, error = false) {
    clearTimeout(messageTimer)
    s.status = {text, error}
    if (error) log(text, true)
    messageTimer = setTimeout(
      () => {
        s.status = null
      },
      error ? 6500 : 2300
    )
  }
  function fail(error) {
    message(error.message ?? String(error), true)
  }
  async function request(label, fn) {
    if (s.busy) return
    s.busy = label
    try {
      return await fn()
    } catch (error) {
      fail(error)
    } finally {
      s.busy = ''
    }
  }
  function ask(modal) {
    if (pending) return Promise.resolve(false)
    s.modal = modal
    return new Promise(resolve => {
      pending = resolve
    })
  }
  function finishModal(success) {
    s.modal = null
    pending?.(success)
    pending = undefined
  }
  function historyState() {
    designDirty.value = history.dirty
    s.transforming = false
    s.canUndo = history.undoable
    s.canRedo = history.redoable
  }
  function commit(key, single) {
    history.commit(s.design, key, s.transforming ? undefined : single)
    historyState()
  }
  function adopt(item) {
    const {after, disk} = item
    const before = s.code
    const code = after.code
    const focus = item.rows.find(row => row.kind === 'added') ?? item.rows.find(row => row.kind === 'updated')
    setMode('design')
    s.design = copy(after.design)
    s.code = code
    s.codeFocus = null
    s.revision++
    s.ids = [focus?.node.id ?? (get(s.ids.at(-1)) ? s.ids.at(-1) : ROOT)]
    history.commit(s.design, undefined, undefined, before === code ? undefined : {before, after: code})
    if (disk) {
      history.setSaved(disk.design)
      savedCode.value = disk.code
    }
    historyState()
    if (disk) bridge.markDirty(s.dirty)
    s.fit = true
  }

  function step(offset) {
    if (!history || s.mode !== 'design') return
    const change = history.transition(offset)
    if (change) {
      if (s.code !== change.from) {
        message('这一步也会更改代码。请先在代码页撤销后续编辑，避免丢失手写内容。', true)
        return
      }
      s.code = change.to
      s.codeFocus = null
      s.revision++
    }
    s.design = history.step(offset)
    s.ids = s.ids.filter(get)
    if (!s.ids.length) s.ids = [ROOT]
    historyState()
  }
  function select(id, multi = false) {
    const node = get(id)
    if (!node) return
    if (multi && id !== ROOT && node.parent === s.active.parent && node.page === s.active.page) {
      s.ids = s.ids.includes(id) ? s.ids.filter(value => value !== id) : [...s.ids, id]
      if (!s.ids.length) s.ids = [ROOT]
    } else s.ids = [id]
    for (let item = node; item.parent; item = get(item.parent)) {
      const parent = get(item.parent)
      if (parent.type === 'tabs' && parent.value !== item.page) {
        parent.value = item.page
        commit()
      }
    }
  }
  function add(type, point, parent = ROOT) {
    if (s.mode !== 'design') setMode('design')
    try {
      const item = addControl(s.design, type, point, parent)
      select(item.id)
      s.inspector = 'properties'
      commit()
      return item
    } catch (error) {
      fail(error)
    }
  }
  function remove() {
    if (s.mode !== 'design' || s.active.id === ROOT) return
    const ids = subtreeIds(tree.value, s.ids)
    s.design.controls = toRaw(s.design.controls).filter(item => !ids.has(item.id))
    select(ROOT)
    commit()
  }
  function copySelected() {
    if (s.active.id !== ROOT) clipboard = collect(s.design, s.ids, tree.value)
  }
  function pasteControls() {
    if (!clipboard.length) return
    try {
      s.ids = paste(s.design, clipboard)
      clipboard = collect(s.design, s.ids, tree.value)
      commit()
    } catch (error) {
      fail(error)
    }
  }
  function duplicate() {
    if (s.active.id === ROOT) return
    copySelected()
    pasteControls()
  }
  function change(key, value, keyForHistory = key) {
    const item = s.active
    try {
      if (key === 'name') {
        if (
          !isIdentifier(value) ||
          [s.design.window, ...s.design.controls].some(node => node !== item && node.name === value)
        ) {
          throw new Error('名称须唯一，以汉字、字母或下划线开头')
        }
        if (item.name !== value && item.id !== ROOT) {
          const result = renameReferences(s.code, item.name, value)
          if (result.count) {
            const before = s.code
            item.name = value
            s.code = result.code
            s.codeFocus = null
            s.revision++
            history.commit(s.design, undefined, undefined, {before, after: s.code})
            historyState()
            message('名称已更新，同步了 ' + result.count + ' 处组件引用')
            return true
          }
          if (result.manual) message('名称已更改，请手动核对 event.js 中的 ' + item.name + ' 引用。')
        }
      }
      if (key === 'text' && item.type === ROOT && !value.trim()) throw new Error('窗口标题不能为空')
      if (key === 'parent') changeParent(s.design, item, value, tree.value)
      else if (['x', 'y', 'width', 'height'].includes(key)) {
        if (!Number.isFinite(value)) throw new Error('请输入有效数字')
        setFrame(s.design, item, {[key]: value}, tree.value)
      } else if (key === 'items' || key === 'rows') {
        if (key === 'items' && !value.length) throw new Error('请至少保留一项')
        if (item.type === 'tabs' && children(s.design, item.id).some(child => child.page >= value.length)) {
          throw new Error('请先移出即将删除的选项卡内的控件')
        }
        item[key] = value
        item.value = Math.min(item.value, value.length - 1)
      } else if (key === 'page') {
        item.page = value
        s.get(item.parent).value = value
      } else if (['min', 'max', 'value', 'step'].includes(key) && 'min' in item) {
        const next = {...item, [key]: value}
        if (!Number.isFinite(value) || next.min >= next.max || next.step <= 0)
          throw new Error('请检查取值范围和步长')
        item[key] = value
        item.value = clamp(item.value, item.min, item.max)
      } else {
        item[key] = value
        if (item.type === 'radio' && (key === 'checked' || key === 'group') && item.checked) {
          s.design.controls
            .filter(
              node =>
                node !== item &&
                node.type === 'radio' &&
                node.group === item.group &&
                item.parent === node.parent
            )
            .forEach(node => {
              node.checked = false
            })
        }
      }
      const isolated = [
        'text',
        'placeholder',
        'name',
        'color',
        'background',
        'accent',
        'disabled',
        'hidden'
      ].includes(key)
      commit(item.id + '-' + keyForHistory, isolated ? item : undefined)
      return true
    } catch (error) {
      fail(error)
      return false
    }
  }
  function arrange(action) {
    const parent = get(s.active.parent)
    if (!parent) return
    if (action === 'front' || action === 'back') reorder(s.design, s.active, action === 'front')
    else {
      const horizontal = ['left', 'center', 'right'].includes(action)
      const key = horizontal ? 'x' : 'y'
      const length = horizontal ? 'width' : 'height'
      const start = s.selected.length > 1 ? Math.min(...s.selected.map(item => item[key])) : 0
      const end =
        s.selected.length > 1 ? Math.max(...s.selected.map(item => item[key] + item[length])) : parent[length]
      for (const item of s.selected) {
        const point = ['left', 'top'].includes(action)
          ? start
          : ['right', 'bottom'].includes(action)
            ? end - item[length]
            : (start + end - item[length]) / 2
        setFrame(s.design, item, {[key]: point}, tree.value)
      }
    }
    commit()
  }
  function setMode(mode) {
    s.flushDrag?.()
    if (mode === 'preview') s.ai.open = false
    s.preview = mode === 'preview' ? copy(toRaw(s.design)) : null
    s.mode = mode
  }
  function editEvent(item, key = controls[item.type].events[0]) {
    try {
      const result = ensureHandler(s.code, item, key)
      select(item.id)
      if (item.events[key] !== result.name) {
        item.events[key] = result.name
        commit(undefined, item)
      }
      s.code = result.code
      setMode('code')
      s.codeFocus = {offset: result.offset}
    } catch (error) {
      setMode('code')
      fail(error)
    }
  }
  function setBinding(key, name) {
    if (name) s.active.events[key] = name
    else delete s.active.events[key]
    commit(undefined, s.active)
  }
  function zoomTo(value) {
    if (value === 'fit') s.fit = true
    else {
      s.fit = false
      s.zoom = clamp(Math.round(value * 100) / 100, 0.15, 2.5)
    }
  }
  function load(result, {restore = false, keepSelection = false} = {}) {
    if (!result) return
    s.ai.reset(restore)
    const {json, ...project} = result
    const design = JSON.parse(json)
    const id = restore ? s.active.id : design.controls.find(item => item.type === 'button')?.id
    Object.assign(s, project, {design})
    s.revision++
    history = snapshotHistory(s.design)
    savedCode.value = s.code
    s.external = false
    s.buildResult = null
    s.preview = restore && s.mode === 'preview' ? copy(toRaw(s.design)) : null
    historyState()
    if (!keepSelection) s.ids = [get(id) ? id : ROOT]
    if (!restore) {
      s.mode = 'design'
      s.sidebar = 'library'
      s.inspector = 'properties'
      s.fit = true
      s.logOpen = false
      s.logs = []
      s.codeFocus = null
      clipboard = []
    }
    s.ready = true
  }
  async function leaveCurrent() {
    if (s.running) {
      message('请先停止正在运行的项目')
      return false
    }
    if (s.dirty) {
      const result = await ask({kind: 'discard', title: '要保存当前更改吗？'})
      if (result === 'save') return save()
      return result === 'discard'
    }
    return true
  }
  function snapshot() {
    // Cross contextBridge once with a string instead of cloning thousands of objects.
    // The main process still validates the parsed model before writing anything.
    return {json: JSON.stringify(toRaw(s.design)), code: s.code}
  }
  async function newProject(isCopy = false) {
    if (!isCopy && !(await leaveCurrent())) return false
    if (s.running) {
      message('请先停止正在运行的项目')
      return false
    }
    return ask({
      kind: 'create',
      template: isCopy ? 'copy' : 'blank',
      name: isCopy ? s.name + (s.dir ? ' 副本' : '') : '我的应用',
      error: ''
    })
  }
  async function chooseParent() {
    await request('选择目录', async () => {
      s.parent = await bridge.chooseParent()
    })
  }
  async function create() {
    const modal = s.modal
    if (!modal || s.busy) return
    s.busy = '创建项目'
    try {
      const result = await bridge.create(
        modal.name.trim(),
        modal.template,
        modal.template === 'copy' ? snapshot() : null
      )
      const isCopy = modal.template === 'copy'
      load(result, {restore: isCopy, keepSelection: isCopy})
      finishModal(true)
      message('已创建 ' + s.name)
    } catch (error) {
      modal.error = error.message
    } finally {
      s.busy = ''
    }
  }
  async function open(index) {
    if (!(await leaveCurrent())) return
    await request('打开项目', async () => {
      const result = await bridge.open(index)
      if (result) {
        load(result)
        message('已打开 ' + s.name)
      }
    })
  }
  async function reload() {
    if (s.dirty && !(await ask({kind: 'reload', title: '重新加载磁盘上的文件？'}))) return
    await request('重新加载', async () => {
      load(await bridge.reload(), {restore: true})
      message('已重新加载设计和代码')
    })
  }
  async function save(force = false, quiet = false) {
    if (!s.dir) return newProject(true)
    const result = await request('保存项目', async () => {
      if (s.transforming) commit()
      const data = snapshot()
      const markSaved = history.beginSave()
      const result = await bridge.save(data, force)
      if (!result.conflict) {
        markSaved()
        savedCode.value = data.code
        designDirty.value = history.dirty
        s.external = false
        if (!quiet) message('已保存')
      }
      return result
    })
    if (!result) return false
    if (!result.conflict) return true
    const overwrite = await ask({kind: 'conflict', title: '磁盘上的项目已更改'})
    if (overwrite === 'copy') return newProject(true)
    return overwrite === true && save(true, quiet)
  }
  async function execute(build = false) {
    if (s.busy) return
    if (s.running && !build) {
      await request('停止运行', bridge.stop)
      return
    }
    try {
      const missing = missingHandlers(s.design, s.code)
      if (missing.length) throw new Error('请补充已绑定的函数 ' + missing.join('、'))
    } catch (error) {
      setMode('code')
      fail(error)
      return
    }
    if (!(await save(false, true))) return
    await request(build ? '正在打包' : '正在启动', async () => {
      if (build) {
        s.logOpen = true
        s.buildResult = null
        log('开始打包 ' + s.name)
        s.buildResult = await bridge.build()
        log('打包完成  ' + s.buildResult.binary)
        message('已打包，可在输出目录独立启动')
      } else {
        await bridge.run()
        s.running = true
        log('已运行 ' + s.name)
      }
    })
  }
  function command(key) {
    if (!s.ready || s.modal || s.busy) return
    s.flushDrag?.()
    // Commit pending numeric values, names and multi-line fields before a menu shortcut.
    const focused = document.activeElement
    if (focused?.closest('.inspector')) focused.blur()
    const actions = {
      new: () => newProject(),
      open: () => open(),
      save: () => save(),
      saveClose: async () => {
        if (!(await save(false, true))) return
        await nextTick()
        if (!s.dirty) bridge.closeSaved()
        else message('保存期间有新的编辑，已保留窗口。')
      },
      saveAs: () => newProject(true),
      assistant: () => s.ai.toggle(),
      build: () => execute(true),
      run: () => execute(),
      undo: () => step(-1),
      redo: () => step(1)
    }
    return actions[key]?.()
  }
  function keyboard(event) {
    if (!s.ready || s.modal || isComposing(event) || event.defaultPrevented || s.busy) return
    const mod = event.ctrlKey || event.metaKey
    const key = event.key.toLowerCase()
    const typing = event.target.closest('input, textarea, select, [contenteditable], .cm-editor')
    let action
    if (event.target.closest('.assistant-panel') && !(mod && (key === 'k' || key === 's'))) return
    if (mod && !(s.isMac && event.metaKey)) {
      if (key === 'k') action = () => command('assistant')
      if (key === 's') action = () => command(event.shiftKey ? 'saveAs' : 'save')
      if (key === 'o') action = () => command('open')
      if (key === 'n') action = () => command('new')
      if (key === 'r') action = () => command('run')
      if (key === 'b' && event.shiftKey) action = () => command('build')
    }
    if (s.mode === 'preview' && key === 'escape') action = () => setMode('design')
    if (s.mode === 'design' && !typing) {
      if (mod) {
        if (key === 'z') action = () => step(event.shiftKey ? 1 : -1)
        if (key === 'y') action = () => step(1)
        if (key === 'c') action = copySelected
        if (key === 'v') action = pasteControls
        if (key === 'd') action = duplicate
        if (key === '0') action = () => zoomTo('fit')
        if (key === '=' || key === '+') action = () => zoomTo(s.zoom + 0.1)
        if (key === '-') action = () => zoomTo(s.zoom - 0.1)
      }
      if (key === 'delete' || key === 'backspace') action = remove
      if (key === 'escape') action = () => select(ROOT)
      const delta = {arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1]}[key]
      if (delta && s.active.id !== ROOT) {
        const [dx, dy] = delta.map(n => n * (event.shiftKey ? 10 : 1))
        action = () => {
          for (const item of s.selected)
            setFrame(s.design, item, {x: item.x + dx, y: item.y + dy}, tree.value)
          commit('nudge-' + s.ids.join(','))
        }
      }
    }
    if (action) {
      event.preventDefault()
      s.flushDrag?.()
      action()
    }
  }
  async function init() {
    unsubscribe = bridge.onEvent(({type, value}) => {
      if (type === 'log') log(value)
      if (type === 'proposal') {
        s.hasProposal = value
        if (value) s.message('收到新方案，请在 AI 协作中审阅')
      }
      if (type === 'external') {
        s.external = true
        if (value) fail(value)
      }
      if (type === 'stopped') {
        s.running = false
        log('项目已停止')
      }
      if (type === 'command') command(value)
    })
    await request('初始化', async () => load(await bridge.start()))
    window.addEventListener('keydown', keyboard, true)
    await nextTick()
    await bridge.appearance(s.theme).catch(fail)
  }
  watch(
    () => s.dirty,
    value => bridge.markDirty(value)
  )
  watch(
    () => s.theme,
    value => {
      localStorage.setItem('appearance', value)
      bridge.appearance(value).catch(fail)
    }
  )
  function dispose() {
    unsubscribe?.()
    clearTimeout(messageTimer)
    window.removeEventListener('keydown', keyboard, true)
  }
  s.ai = createAssistant(s, bridge, {snapshot, save, adopt, commit})
  return Object.assign(s, {
    init,
    dispose,
    command,
    select,
    message,
    add,
    remove,
    duplicate,
    step,
    commit,
    change,
    arrange,
    log,
    setMode,
    zoomTo,
    editEvent,
    setBinding,
    create,
    chooseParent,
    finishModal,
    open,
    reload,
    reveal: which => bridge.reveal(which).catch(fail),
    get,
    parentChoices: item => {
      const index = tree.value
      if (!index.byParent.has(item.id)) return index.parents.filter(node => node !== item)
      const blocked = subtreeIds(index, [item.id])
      return index.parents.filter(node => !blocked.has(node.id))
    }
  })
}
