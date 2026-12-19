package project

import (
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func writeFile(t *testing.T, path, data string) {
	t.Helper()
	if err := os.MkdirAll(filepath.Dir(path), 0755); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(path, []byte(data), 0644); err != nil {
		t.Fatal(err)
	}
}

func TestProjectCommands(t *testing.T) {
	dir := t.TempDir()
	design := filepath.Join(dir, "frontend", "src", "win", "design.json")
	writeFile(t, filepath.Join(dir, "frontend", "package.json"), `{"scripts":{"dev":"vite"}}`)
	if root := Root(design); root != "" {
		t.Fatalf("treated a frontend folder as a project: %q", root)
	}
	writeFile(t, filepath.Join(dir, "package.json"), `{"scripts":{"dev":"electron .","build":"electron-builder"}}`)
	for _, kind := range []string{"npm run ", "wails3 "} {
		if kind == "wails3 " {
			writeFile(t, filepath.Join(dir, "go.mod"), "module example.org/window\n\nrequire (\n\t"+wailsModule+" v3.1.0\n)\n")
		}
		if root := Root(design); root != filepath.ToSlash(dir) {
			t.Fatalf("root = %q, want %q", root, dir)
		}
		for _, action := range []string{"dev", "build"} {
			if cmd, err := Command(dir, action); err != nil || cmd != kind+action {
				t.Fatalf("command = %q, %v", cmd, err)
			}
		}
	}
	for _, path := range []string{dir, ""} {
		if cmd, err := Command(path, "doctor"); err != nil || cmd != "wails3 doctor" {
			t.Fatal(cmd, err)
		}
	}
}

func TestRejectUnsupportedProjects(t *testing.T) {
	dir := t.TempDir()
	assertRejected := func(path, action string) {
		t.Helper()
		if cmd, err := Command(path, action); cmd != "" || err == nil {
			t.Fatalf("unexpected command %q for %q in %q", cmd, action, path)
		}
	}
	assertRejected("", "dev")
	assertRejected(dir, "build")
	writeFile(t, filepath.Join(dir, "package.json"), `{"scripts":{"dev":"vite"}}`)
	assertRejected(dir, "build")
	assertRejected(dir, "dev && echo unexpected")
	for _, directive := range []string{
		"// require " + wailsModule + " v3.1.0",
		"require " + wailsModule + " v3.1.0 // indirect",
		"require " + wailsModule + "0 v30.0.0",
		"replace " + wailsModule + " => ./other",
		"require (",
	} {
		writeFile(t, filepath.Join(dir, "go.mod"), "module example.org/app\n"+directive+"\n")
		for _, action := range []string{"dev", "build"} {
			assertRejected(dir, action)
		}
		if got := Root(filepath.Join(dir, "design.json")); got != "" {
			t.Fatalf("recognized unsupported Go project %q with %s", got, strings.TrimSpace(directive))
		}
	}
}
