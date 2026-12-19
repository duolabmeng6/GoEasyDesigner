# GoEasyDesigner frontend

Use Node.js 26.15.1 and pnpm 12.30.1. Vue and the Wails JavaScript runtime are pinned to 3.5.48 and 3.1.0.

```sh
pnpm install --frozen-lockfile
pnpm run dev --host 127.0.0.1 --port 5173 --strictPort
```

Open the Vite URL for browser editing. To exercise the UI from another shell, run `python ../tests/browser.py` with Playwright and Chromium installed. Enable multiple downloads so Save can export `design.json`, `__aux_code.js` and, when present, `event.js`. Select the design and event files together when reopening. Local filesystem access, process control and native dialogs require the desktop client.

Run `pnpm run build` before compiling Go directly. The desktop entry point embeds `dist/`. The Wails 3 bridge lives in `src/desktop.js`. It uses named service calls and passes the data field of Wails events to the designer. Run `pnpm run check` for ESLint and Node tests. The editor imports the same event template as the standalone window.

The default project template lives under `../TemplateProject/window`. Its renderer uses the event names in the saved design. Common controls and style helpers are copied into each new project by `template.go`.
