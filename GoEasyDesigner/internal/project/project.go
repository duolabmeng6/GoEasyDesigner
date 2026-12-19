// Package project discovers runnable projects and selects fixed CLI actions.
package project

import (
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"

	"golang.org/x/mod/modfile"
)

const wailsModule = "github.com/wailsapp/wails/v3"

// CheckModule checks the module declaration without invoking Go or downloading
// dependencies. A project without a go.mod can be a standalone JS project.
func CheckModule(root fs.FS) (bool, error) {
	data, err := fs.ReadFile(root, "go.mod")
	if errors.Is(err, fs.ErrNotExist) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	module, err := modfile.ParseLax("go.mod", data, nil)
	if err != nil {
		return false, fmt.Errorf("无法解析项目 go.mod: %w", err)
	}
	for _, dep := range module.Require {
		if dep.Mod.Path == wailsModule && !dep.Indirect {
			return true, nil
		}
	}
	return false, errors.New("仅支持 Wails 3 窗口项目，请检查 go.mod 或使用内置模板新建项目")
}

func Command(dir, action string) (string, error) {
	switch action {
	case "doctor":
		return "wails3 doctor", nil
	case "dev", "build":
	default:
		return "", fmt.Errorf("未知项目操作 %q", action)
	}
	if dir == "" {
		return "", errors.New("请先打开项目")
	}
	root := os.DirFS(dir)
	wails, err := CheckModule(root)
	if err != nil {
		return "", err
	}
	if wails {
		return "wails3 " + action, nil
	}
	scripts, err := packageScripts(root)
	if err != nil {
		return "", err
	}
	if scripts[action] == "" {
		return "", fmt.Errorf("package.json 缺少 %s 脚本", action)
	}
	return "npm run " + action, nil
}

func packageScripts(root fs.FS) (map[string]string, error) {
	data, err := fs.ReadFile(root, "package.json")
	if err != nil {
		return nil, fmt.Errorf("无法识别项目: %w", err)
	}
	var pkg struct{ Scripts map[string]string }
	if err := json.Unmarshal(data, &pkg); err != nil {
		return nil, fmt.Errorf("无法解析项目 package.json: %w", err)
	}
	return pkg.Scripts, nil
}

// Root walks up from design.json. Never run an inner Vite frontend as the
// desktop project or continue above an unsupported Go module.
func Root(path string) string {
	for current := filepath.Dir(path); ; current = filepath.Dir(current) {
		wails, err := CheckModule(os.DirFS(current))
		if err != nil {
			return ""
		}
		if wails {
			return filepath.ToSlash(current)
		}
		if filepath.Base(current) != "frontend" {
			if scripts, err := packageScripts(os.DirFS(current)); err == nil && (scripts["dev"] != "" || scripts["build"] != "") {
				return filepath.ToSlash(current)
			}
		}
		if filepath.Dir(current) == current {
			return ""
		}
	}
}
