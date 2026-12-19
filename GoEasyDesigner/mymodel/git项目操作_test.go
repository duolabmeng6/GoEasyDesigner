package mymodel

import (
	"archive/zip"
	"os"
	"path/filepath"
	"testing"
)

func writeTemplate(t *testing.T, files map[string]string) string {
	t.Helper()
	path := filepath.Join(t.TempDir(), "template.zip")
	file, err := os.Create(path)
	if err != nil {
		t.Fatal(err)
	}
	writer := zip.NewWriter(file)
	for name, contents := range files {
		entry, err := writer.Create(name)
		if err != nil {
			t.Fatal(err)
		}
		if _, err := entry.Write([]byte(contents)); err != nil {
			t.Fatal(err)
		}
	}
	if err := writer.Close(); err != nil {
		t.Fatal(err)
	}
	if err := file.Close(); err != nil {
		t.Fatal(err)
	}
	return path
}

func TestLocalTemplate(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "新项目")
	source := writeTemplate(t, map[string]string{
		"window-main/go.mod":                       "module window\nrequire github.com/wailsapp/wails/v3 v3.1.0\n",
		"window-main/frontend/src/win/design.json": "[]",
	})
	if err := E下载github项目(source, dir); err != nil {
		t.Fatal(err)
	}
	if data, err := os.ReadFile(filepath.Join(dir, "frontend/src/win/design.json")); err != nil || string(data) != "[]" {
		t.Fatalf("invalid project: %q, %v", data, err)
	}
	if E下载github项目(source, dir) == nil {
		t.Fatal("overwrote existing project")
	}
}

func TestRejectInvalidTemplateBeforeWriting(t *testing.T) {
	for _, files := range []map[string]string{
		{"app/go.mod": "module incompatible\n"},
		{"app/file": "", "extra/file": ""},
		{"app/../outside": ""},
		{"app/path\\outside": ""},
	} {
		dir := filepath.Join(t.TempDir(), "新项目")
		if err := E下载github项目(writeTemplate(t, files), dir); err == nil {
			t.Fatalf("accepted invalid template: %v", files)
		}
		if _, err := os.Stat(dir); !os.IsNotExist(err) {
			t.Fatalf("unexpected project directory %s: %v", dir, err)
		}
	}
}
