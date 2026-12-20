import {build} from 'vite'
import vue from '@vitejs/plugin-vue'

// The project checker travels with editable projects. It works without pnpm,
// a network connection, or access to a copy of the editor repository.
await build({
  configFile: false,
  build: {
    target: 'es2023',
    outDir: 'window/tools',
    emptyOutDir: true,
    minify: false,
    lib: {entry: 'src/assistant/changes.js', formats: ['es'], fileName: () => 'engine.mjs'},
    license: {fileName: 'THIRD_PARTY.md'}
  }
})

await build({
  configFile: false,
  plugins: [vue()],
  define: {'process.env.NODE_ENV': '"production"'},
  build: {
    target: 'es2023',
    outDir: 'window/tools',
    emptyOutDir: false,
    lib: {
      entry: 'src/assistant/preview.js',
      formats: ['iife'],
      name: 'DesignPreview',
      fileName: () => 'preview.js',
      cssFileName: 'preview'
    },
    license: {fileName: 'PREVIEW-LICENSES.md'}
  }
})
