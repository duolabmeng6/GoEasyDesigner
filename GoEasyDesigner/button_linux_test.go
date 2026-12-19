package main

import (
	"encoding/json"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"
)

// Run on an isolated X display with the files downloaded by tests/browser.py.
func TestCompiledButton(t *testing.T) {
	exported := os.Getenv("GED_BUTTON_EXPORT")
	if exported == "" {
		t.Skip("set GED_BUTTON_EXPORT to the browser test output, then run under Xvfb")
	}
	root := filepath.Join(t.TempDir(), "hello project")
	if err := createWindowProject(root, "wails3"); err != nil {
		t.Fatal(err)
	}
	var design []struct {
		Text     string
		Children []struct {
			Left, Top any
			Click     string `json:"event_click"`
		} `json:"childComponents"`
	}
	for _, filename := range []string{"design.json", "event.js", "__aux_code.js"} {
		data, err := os.ReadFile(filepath.Join(exported, filename))
		if err != nil {
			t.Fatal(err)
		}
		switch filename {
		case "design.json":
			if err := json.Unmarshal(data, &design); err != nil {
				t.Fatal(err)
			}
		case "event.js":
			if !strings.Contains(string(data), "Message: '祖国 你好'") {
				t.Fatal("missing greeting")
			}
		}
		if err := os.WriteFile(filepath.Join(root, "frontend/src/win", filename), data, 0644); err != nil {
			t.Fatal(err)
		}
	}
	if len(design) != 1 || len(design[0].Children) != 1 || design[0].Children[0].Click != "Button1Click" {
		t.Fatal("missing button binding")
	}
	button := design[0].Children[0]
	build := exec.Command("wails3", "build")
	build.Dir = root
	if out, err := build.CombinedOutput(); err != nil {
		t.Fatalf("wails3 build: %v\n%s", err, out)
	}

	// The binary must run without the source tree as its working directory.
	executable := filepath.Join(t.TempDir(), "HelloChina")
	if err := os.Rename(filepath.Join(root, "build/bin/Window"), executable); err != nil {
		t.Fatal(err)
	}
	app := exec.Command(executable)
	app.Dir = filepath.Dir(executable)
	app.Stderr = os.Stderr
	if err := app.Start(); err != nil {
		t.Fatal(err)
	}
	defer func() { _ = app.Process.Kill(); _ = app.Wait() }()
	find := func(title string) string {
		out, _ := exec.Command("xdotool", "search", "--all", "--onlyvisible", "--pid", strconv.Itoa(app.Process.Pid), "--name", "^"+title+"$").Output()
		return strings.TrimSpace(string(out))
	}
	offset := func(value any) string {
		n, err := strconv.Atoi(fmt.Sprint(value))
		if err != nil {
			t.Fatal(err)
		}
		return strconv.Itoa(n + 16)
	}
	x, y := offset(button.Left), offset(button.Top)
	deadline := time.Now().Add(30 * time.Second)
	for time.Now().Before(deadline) {
		if find("提示") != "" {
			t.Log("PASS: standalone window opened the greeting dialog")
			return
		}
		if id := find(design[0].Text); id != "" {
			if out, err := exec.Command("xdotool", "mousemove", "--window", id, x, y, "click", "1").CombinedOutput(); err != nil {
				t.Fatalf("click: %v %s", err, out)
			}
		}
		time.Sleep(400 * time.Millisecond)
	}
	t.Fatal("the compiled application did not show the 提示 dialog")
}
