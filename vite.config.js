import {defineConfig} from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  base: './',
  build: {
    target: 'es2023',
    license: {fileName: 'THIRD_PARTY.md'},
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {name: 'pinyin', test: /pinyin-pro/},
            {name: 'syntax', test: /@lezer/}
          ]
        }
      }
    }
  },
  server: {host: '127.0.0.1'}
})
