package main

import (
	"encoding/json"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/internal/project"
)

func TestProjectWorkflow(t *testing.T) {
	app, err := NewApp()
	if err != nil {
		t.Fatal(err)
	}
	defer app.close()
	root := filepath.Join(t.TempDir(), "窗口 project")
	if got := app.E下载github项目("wails3", root); got != "success" {
		t.Fatal(got)
	}
	if got := app.E下载github项目("wails3", root); got == "success" {
		t.Fatal("replaced existing project")
	}
	designs := app.E搜索文件(root, "design.json")
	if len(designs) != 1 {
		t.Fatalf("designs: %v", designs)
	}
	if actual := app.E项目根目录(designs[0]); actual != filepath.ToSlash(root) {
		t.Fatalf("got %q, want %q", actual, root)
	}
	for action, want := range map[string]string{"dev": "wails3 dev", "build": "wails3 build"} {
		if got, err := project.Command(root, action); err != nil || got != want {
			t.Fatalf("%s returned %s, %v", action, got, err)
		}
	}
	data, err := app.E读入文件(designs[0])
	if err != nil {
		t.Fatal(err)
	}
	var win []map[string]any
	if err = json.Unmarshal([]byte(data), &win); err != nil {
		t.Fatal(err)
	}
	if len(win) != 1 || win[0]["componentName"] != "Window" {
		t.Fatal("missing root window")
	}
	win[0]["text"] = "祖国 你好"
	modified, err := json.Marshal(win)
	if err != nil {
		t.Fatal(err)
	}
	if err = app.E保存(designs[0], string(modified)); err != nil {
		t.Fatal(err)
	}
	if read, err := app.E读入文件(designs[0]); err != nil || read != string(modified) {
		t.Fatalf("reopen failed: %v", err)
	}
	for _, name := range []string{"main.go", "go.mod", "go.sum", "Taskfile.yml", "build/config.yml", "frontend/vite.config.js", "frontend/pnpm-lock.yaml", "frontend/src/win/__load_data.js", "frontend/src/win/__aux_code.js", "frontend/src/components/boxs/el/Button/Button.vue"} {
		if _, err := os.Stat(filepath.Join(root, name)); err != nil {
			t.Fatal(err)
		}
	}
	code, err := app.E读入文件(filepath.Join(root, "frontend/src/win/event.js"))
	if err != nil || !strings.Contains(code, "@wailsio/runtime") {
		t.Fatal("missing v3 event template")
	}
	if err := app.E保存(root, "test"); err == nil {
		t.Fatal("expected error writing to a directory")
	}
}

func TestBuildLogEscapes(t *testing.T) {
	log := "\033[32m成功\033[0m \033]8;;https://v3.wails.io/\033\\wails3 docs\033]8;;\033\\"
	if got := ansi.ReplaceAllString(log, ""); got != "成功 wails3 docs" {
		t.Fatalf("log: %q", got)
	}
}
