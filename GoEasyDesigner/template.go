package main

import (
	"embed"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
)

// A generated project gets its own copy of the controls, with no dependency on
// the designer checkout. Keep Go module files as templates so go:embed sees them.
//
//go:embed TemplateProject/window/*.tmpl TemplateProject/window/go.sum TemplateProject/window/Taskfile.yml TemplateProject/window/build
//go:embed TemplateProject/window/frontend/*.html TemplateProject/window/frontend/*.json TemplateProject/window/frontend/*.yaml all:TemplateProject/window/frontend/src
//go:embed frontend/src/components/boxs/*/*/*.vue
//go:embed frontend/src/public.js frontend/src/Helper.js frontend/vite.config.js frontend/public/font-awesome.css frontend/public/webfonts
var windowFiles embed.FS

// Only the design, event handlers and component mapping differ from a blank window.
//
//go:embed all:TemplateProject/hello
var helloFiles embed.FS

func createWindowProject(dir, template string) error {
	if err := os.Mkdir(dir, 0755); err != nil {
		return err
	}
	return fs.WalkDir(windowFiles, ".", func(path string, entry fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if entry.IsDir() || strings.HasSuffix(path, "Attr.vue") {
			return nil
		}
		name := strings.TrimSuffix(strings.TrimPrefix(path, "TemplateProject/window/"), ".tmpl")
		files := windowFiles
		if template == "hello" {
			switch name {
			case "frontend/src/win/design.json", "frontend/src/win/event.js", "frontend/src/win/__aux_code.js":
				files = helloFiles
				path = "TemplateProject/hello/" + filepath.Base(name)
			}
		}
		file, err := files.ReadFile(path)
		if err != nil {
			return err
		}
		if name == "gitignore" {
			name = ".gitignore"
		}
		dest := filepath.Join(dir, filepath.FromSlash(name))
		if err = os.MkdirAll(filepath.Dir(dest), 0755); err != nil {
			return err
		}
		return os.WriteFile(dest, file, 0644)
	})
}
