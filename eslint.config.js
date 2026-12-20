import {isBuiltin} from 'node:module'
import {pathToFileURL} from 'node:url'
import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

const template = new URL('./window/', import.meta.url).href
const desktop = new URL('./desktop/', import.meta.url).href
const boundaries = {
  meta: {type: 'problem', schema: []},
  create(context) {
    const file = pathToFileURL(context.filename)
    const portable = file.href.startsWith(template)
    const host = portable && /^(?:[^/]+\.cjs|vite\.config\.js)$/.test(file.href.slice(template.length))

    function check(node) {
      const name =
        node?.type === 'TemplateLiteral' && !node.expressions.length
          ? node.quasis[0].value.cooked
          : node?.value
      if (typeof name !== 'string') return
      const local = /^(?:[./\\]|file:|[a-z]:[\\/])/i.test(name) ? URL.parse(name, file) : null
      if (portable && local && !local.href.startsWith(template)) {
        context.report({
          node,
          message: '独立项目无法导入 ' + name + '，请将共享模块放进 window/，由设计器引用。'
        })
      } else if (
        !host &&
        (isBuiltin(name) ||
          /^electron(?:\/|$)/.test(name) ||
          local?.href.startsWith(desktop) ||
          local?.pathname.endsWith('.cjs'))
      ) {
        context.report({node, message: '渲染进程不能导入 ' + name + '，请通过 preload 暴露受限的窗口操作。'})
      }
    }

    return {
      'ImportDeclaration, ImportExpression, ExportNamedDeclaration, ExportAllDeclaration': node =>
        check(node.source),
      'CallExpression[callee.name="require"]': node => check(node.arguments[0])
    }
  }
}

export default [
  {ignores: ['**/dist/**', 'window/tools/**', '**/out/**', 'release/**', 'coverage/**', 'test-results/**']},
  js.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    files: ['**/*.{js,cjs,mjs,vue}'],
    languageOptions: {ecmaVersion: 'latest'},
    rules: {
      'no-debugger': 'error',
      'no-unused-vars': ['error', {argsIgnorePattern: '^_', caughtErrors: 'none'}],
      eqeqeq: ['error', 'always', {null: 'ignore'}],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-eval': 'error'
    }
  },
  {
    files: ['src/**', 'window/src/**', 'window/*.js', 'examples/**', 'tests/**'],
    languageOptions: {globals: globals.browser}
  },
  {
    files: ['desktop/**', '**/*.cjs', 'scripts/**', 'tests/**', '**/vite.config.js', 'eslint.config.js'],
    languageOptions: {globals: globals.node}
  },
  {
    files: ['{src,window,examples}/**/*.{js,mjs,cjs,vue}'],
    plugins: {designer: {rules: {boundaries}}},
    rules: {'designer/boundaries': 'error'}
  },
  {
    files: ['**/*.vue'],
    rules: {
      'vue/multi-word-component-names': 'off',
      'vue/no-mutating-props': ['error', {shallowOnly: true}]
    }
  },
  {
    // Templates pre-import the Chinese API so beginners can type it immediately.
    files: ['window/event.js', 'examples/**/event.js'],
    rules: {
      'no-unused-vars': [
        'error',
        {varsIgnorePattern: '^(组件|窗口|弹窗|确认框|关闭窗口|输出|取时间)$', argsIgnorePattern: '^事件$'}
      ]
    }
  }
]
