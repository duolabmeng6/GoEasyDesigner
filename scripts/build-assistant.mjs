import {build} from 'vite'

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
