# Desktop builds

Use Go 1.27.5, Node.js 26.15.1, pnpm 12.30.1 and Wails 3.1.0. Run commands in the directory with `go.mod`. Linux uses GTK 3 and WebKitGTK 4.1. Install `libgtk-3-dev` and `libwebkit2gtk-4.1-dev` on Debian or Ubuntu.

```sh
go install -tags gtk3 github.com/wailsapp/wails/v3/cmd/wails3@v3.1.0
wails3 build
wails3 task run
```

`wails3 dev` follows `build/config.yml`. It rebuilds the bundled frontend and restarts the app on source changes. The frontend-only Vite server is independent. The Taskfile uses `pnpm install --frozen-lockfile` before building. A manual `go build` or `go test` also needs `frontend/dist` for embedding.

## Release packages

From a native platform shell with Bash and the frontend built, run `bash build/package.sh v0.6.0`. Replace the example version with the release tag. The script sets the Go version variable in `mymodel` and writes to `build/bin`.

| Host | Package |
| --- | --- |
| Linux | GoEasyDesigner executable linked with GTK 3 and WebKitGTK 4.1 and a tar.gz preserving its executable bit |
| Windows | GoEasyDesigner.exe with the manifest and icon from build/windows. Requires the WebView2 runtime |
| macOS | Universal (arm64 and x86_64) GoEasyDesigner.app, GoEasyDesigner_MacOS.zip and a versioned disk image. The ad hoc signature is for local use. Developer ID signing and notarization are separate steps |

Run **Desktop builds** manually on `main` with a `vX.Y.Z` version to build without publishing. The workflow runs the checks on each platform, packages the designer and exercises the packaged `--create-demo` command. macOS combines slices with `lipo`, checks the local signature and verifies the disk image. The separate automatic release workflow requires `发布` in the commit message.

Keep Wails tags in the `vX.Y.Z` series. The existing updater expects `GoEasyDesigner.exe` and `GoEasyDesigner_MacOS.zip`. The browser uses `GoEasyDesigner-vX.Y.Z.dmg`. Publish Electron builds under `electron-vX.Y.Z` on `ElectronDesigner` and keep the stable Wails release as the repository default. Verify checksums and tag targets before publishing.

See [migration and acceptance notes](../VERIFICATION.md) for the browser export and Linux desktop test.

### Attach verified builds to an existing draft

Use the manual **Stage desktop release** workflow on `main` after a successful **Desktop builds** or **Electron desktop** run. Create the corresponding release as a draft targeting that run's full commit SHA. Supply the numeric run and draft IDs. The workflow verifies the branch, workflow, source commit and artifact digests, uploads the expected packages and `SHA256SUMS.txt`, then checks the uploaded digests. Repeating the same run skips matching assets. It does not replace mismatched files or publish the draft. Review the release notes, the download links and the default release before publishing.
