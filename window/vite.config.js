import {fileURLToPath} from 'node:url'
import vue from '@vitejs/plugin-vue'
import {defineConfig} from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [vue()],
  define: {'process.env.NODE_ENV': '"production"'},
  build: {
    target: 'es2023',
    license: {fileName: 'THIRD_PARTY.md'},
    lib: {
      entry: fileURLToPath(new URL('./src/runtime.js', import.meta.url)),
      formats: ['es'],
      fileName: () => 'window.js',
      cssFileName: 'window'
    }
  }
})
