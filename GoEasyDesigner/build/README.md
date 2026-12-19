# Desktop builds

Use Go 1.27.5, Node.js 26.15.1, pnpm 12.30.1 and Wails 3.1.0. Run commands in the directory with `go.mod`. Linux uses GTK 3 and WebKitGTK 4.1. Install `libgtk-3-dev` and `libwebkit2gtk-4.1-dev` on Debian or Ubuntu.

```sh
go install -tags gtk3 github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 build
wails3 task run
```

`wails3 dev` follows `build/config.yml`. It rebuilds the bundled frontend and restarts the app on source changes. The frontend-only Vite server is independent. The Taskfile uses `pnpm install --frozen-lockfile` before building. A manual `go build` or `go test` also needs `frontend/dist` for embedding.

## Release packages

From a native platform shell with Bash and the frontend built, run `bash build/package.sh v0.0.1`. Replace the example version with the release tag. The script sets the Go version variable in `mymodel` and writes to `build/bin`.

| Host | Package |
| --- | --- |
| Linux | GoEasyDesigner executable linked with GTK 3 and WebKitGTK 4.1 |
| Windows | GoEasyDesigner.exe with the manifest and icon from build/windows. Requires the WebView2 runtime |
| macOS | GoEasyDesigner.app, GoEasyDesigner_MacOS.zip and a versioned disk image. The ad hoc signature is for local use. Developer ID signing and notarization are separate steps |

The Desktop builds workflow runs the platform matrix, tests and packaging. The release workflow reuses the matrix for matching pushes and manual dispatches. The latest commit message must contain `发布`. CI-created artifacts require verification on their target operating systems. No release is needed for local tests.

See [migration and acceptance notes](../VERIFICATION.md) for the browser export and Linux desktop test.
