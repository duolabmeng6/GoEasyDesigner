package myfunc

import (
	"fmt"
	"net/http"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"time"
	"unicode/utf16"
)

func E发送跳转代码到ide(address, path string, offset int) bool {
	query := url.Values{
		"type": {"target"},
		"file": {filepath.Base(filepath.FromSlash(strings.ReplaceAll(path, "\\", "/")))},
		"def":  {strconv.Itoa(offset)},
	}
	client := http.Client{Timeout: 2 * time.Second}
	resp, err := client.Get(strings.TrimRight(address, "/") + "/myserver?" + query.Encode())
	if err != nil {
		return false
	}
	defer resp.Body.Close()
	return resp.StatusCode >= 200 && resp.StatusCode < 300
}

// Editors count lines and UTF-16 columns from one, not UTF-8 bytes.
func 计算跳转位置(source, target string) (int, int, bool) {
	before, _, ok := strings.Cut(source, target)
	if !ok || target == "" {
		return 0, 0, false
	}
	line := strings.Count(before, "\n") + 1
	prefix := before[strings.LastIndexByte(before, '\n')+1:]
	return line, len(utf16.Encode([]rune(prefix))) + 1, true
}

func ideCommand(ide, path string, line, column int) *exec.Cmd {
	switch ide {
	case "vscode", "cursor":
		if ide == "vscode" {
			ide = "code"
		}
		return exec.Command(ide, "-g", fmt.Sprintf("%s:%d:%d", path, line, column))
	case "goland", "webstorm":
		return exec.Command(ide, "--line", strconv.Itoa(line), path)
	}
	return nil
}

func E发送跳转代码到ide_命令行方式(ide, path, target string) bool {
	data, err := os.ReadFile(path)
	if err != nil {
		return false
	}
	line, column, ok := 计算跳转位置(string(data), target)
	if !ok {
		return false
	}
	cmd := ideCommand(ide, path, line, column)
	if cmd == nil || cmd.Start() != nil {
		return false
	}
	go cmd.Wait()
	return true
}

func E是否为window系统() bool      { return runtime.GOOS == "windows" }
func E是否为macOS系统() bool       { return runtime.GOOS == "darwin" }
func E是否为UbuntuLinux系统() bool { return runtime.GOOS == "linux" }
