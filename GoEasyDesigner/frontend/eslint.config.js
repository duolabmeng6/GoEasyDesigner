import vue from 'eslint-plugin-vue'
import globals from 'globals'

export default [
    ...vue.configs['flat/base'],
    {
        files: ['src/**/*.{js,vue}', 'vite.config.js', 'tests/**/*.js'],
        languageOptions: {
            ecmaVersion: 'latest',
            sourceType: 'module',
            globals: globals.browser
        },
        rules: {
            'no-debugger': 'error',
            'no-dupe-keys': 'error',
            'no-duplicate-imports': 'error',
            'no-unreachable': 'error',
            'no-const-assign': 'error',
            'no-func-assign': 'error',
            'no-undef': 'error',
            'vue/no-duplicate-attributes': 'error',
            'vue/no-import-compiler-macros': 'error',
            'vue/no-parsing-error': 'error'
        }
    },
    {
        files: ['src/core/**/*.js', 'src/desktop.js', 'tests/**/*.js', 'vite.config.js'],
        rules: {
            'no-unused-vars': 'error',
            'no-var': 'error',
            'prefer-const': 'error',
            'eqeqeq': ['error', 'always', {null: 'ignore'}]
        }
    },
    {files: ['tests/**/*.js', 'vite.config.js'], languageOptions: {globals: globals.node}}
]
