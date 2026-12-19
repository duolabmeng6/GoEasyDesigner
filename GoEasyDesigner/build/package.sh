#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
version=${1:-v0.0.1}
name=GoEasyDesigner
out=build/bin
mkdir -p "$out"
flags="-s -w -X $(go list -m)/mymodel.Version=$version"
case $(go env GOOS) in
  linux)
    go build -tags gtk3,production -ldflags "$flags" -o "$out/$name" .
    ;;
  windows)
    sed -e "s/{{.Name}}/$name/g" -e "s/{{.Info.ProductVersion}}/${version#v}/g" build/windows/wails.exe.manifest > "$out/app.manifest"
    GOOS="$(go env GOHOSTOS)" GOARCH="$(go env GOHOSTARCH)" go run github.com/akavel/rsrc -arch "$(go env GOARCH)" -ico build/windows/icon.ico -manifest "$out/app.manifest" -o designer_windows.syso
    go build -tags production -ldflags "$flags -H windowsgui" -o "$out/$name.exe" .
    ;;
  darwin)
    app="$out/$name.app/Contents"
    mkdir -p "$app/MacOS" "$app/Resources" "$out/app.iconset"
    go build -tags production -ldflags "$flags" -o "$app/MacOS/$name" .
    sed -e "s/{{.Name}}/$name/g" -e "s/{{.Info.ProductName}}/$name/g" \
        -e "s/{{.Info.ProductVersion}}/${version#v}/g" -e 's/{{.Info.Comments}}/Window designer/g' \
        -e 's/{{.Info.Copyright}}/duolabmeng6/g' build/darwin/Info.plist > "$app/Info.plist"
    for size in 16 32 128 256 512; do
      sips -z "$size" "$size" build/appicon.png --out "$out/app.iconset/icon_${size}x${size}.png"
      sips -z "$((2*size))" "$((2*size))" build/appicon.png --out "$out/app.iconset/icon_${size}x${size}@2x.png"
    done
    iconutil -c icns "$out/app.iconset" -o "$app/Resources/iconfile.icns"
    codesign --force --deep --sign - "$out/$name.app"
    cd "$out"
    version="$version" bash ../dmg.sh
    ditto -c -k --keepParent "$name.app" "${name}_MacOS.zip"
    ;;
  *) exit 1 ;;
esac
