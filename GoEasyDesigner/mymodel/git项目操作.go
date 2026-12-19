package mymodel

import (
	"archive/zip"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"

	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/internal/project"
)

func E下载github项目(source, dir string) error {
	if strings.HasPrefix(source, "https://") {
		tmp, err := os.MkdirTemp("", "designer-template-*")
		if err != nil {
			return err
		}
		defer os.RemoveAll(tmp)
		url := strings.TrimSuffix(source, "/") + "/archive/refs/heads/main.zip"
		source = filepath.Join(tmp, "template.zip")
		if err = E下载带进度回调(url, source, nil); err != nil {
			return err
		}
	}
	archive, err := zip.OpenReader(source)
	if err != nil {
		return err
	}
	defer archive.Close()
	return extractProject(&archive.Reader, dir)
}

// GitHub archives contain one wrapper directory. Never merge into an existing project.
func extractProject(archive *zip.Reader, dir string) error {
	entries, err := fs.ReadDir(archive, ".")
	if err != nil {
		return err
	}
	if len(entries) != 1 || !entries[0].IsDir() {
		return fmt.Errorf("模板需要一个根目录")
	}
	for _, file := range archive.File {
		if !fs.ValidPath(strings.TrimSuffix(file.Name, "/")) || strings.Contains(file.Name, "\\") || file.Mode()&os.ModeSymlink != 0 {
			return fmt.Errorf("无效的模板路径 %q", file.Name)
		}
	}
	root, err := fs.Sub(archive, entries[0].Name())
	if err != nil {
		return err
	}
	if _, err = project.CheckModule(root); err != nil {
		return err
	}
	if err = os.Mkdir(dir, 0755); err != nil {
		return err
	}
	return os.CopyFS(dir, root)
}
