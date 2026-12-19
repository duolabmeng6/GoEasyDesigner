import js from '@eslint/js'
import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
  {ignores: ['**/dist/**', '**/out/**', 'release/**', 'coverage/**', 'test-results/**']},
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
