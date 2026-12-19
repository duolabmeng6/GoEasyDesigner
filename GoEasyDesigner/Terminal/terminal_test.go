package Terminal

import (
	"context"
	"errors"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"testing"
	"time"
)

func TestStartStop(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "project space")
	if err := os.Mkdir(dir, 0700); err != nil {
		t.Fatal(err)
	}
	term := NewTerminal()
	term.StopCommand()
	defer term.StopCommand()
	done := make(chan error, 1)
	lines := make(chan string, 10)
	start := func(cmd string) error {
		return term.Start(dir, cmd, func(s string) { lines <- s }, func(err error) { done <- err })
	}
	wait := func() error {
		select {
		case err := <-done:
			return err
		case <-time.After(8 * time.Second):
			t.Fatal("process still running")
			return nil
		}
	}
	cmd := "pwd; sleep 30"
	if runtime.GOOS == "windows" {
		cmd = "cd & ping -n 30 127.0.0.1 >nul"
	}
	if err := start(cmd); err != nil {
		t.Fatal(err)
	}
	select {
	case s := <-lines:
		if !strings.Contains(s, "project space") {
			t.Fatal(s)
		}
	case <-time.After(5 * time.Second):
		t.Fatal("no output")
	}
	if start("echo busy") == nil {
		t.Fatal("overlapping commands")
	}
	term.StopCommand()
	if err := wait(); !errors.Is(err, context.Canceled) {
		t.Fatalf("stop: %v", err)
	}
	if err := start("echo compiled 1>&2"); err != nil {
		t.Fatal(err)
	}
	if err := wait(); err != nil {
		t.Fatal(err)
	}
	select {
	case text := <-lines:
		if !strings.Contains(text, "compiled") {
			t.Fatal(text)
		}
	default:
		t.Fatal("stderr lost")
	}
}

func TestStopAllowsChildCleanup(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("POSIX signal handling")
	}
	term := NewTerminal()
	dir := t.TempDir()
	ready := make(chan struct{}, 1)
	done := make(chan error, 1)
	// Like wails3 dev, the supervisor must be able to clean up its own children.
	err := term.Start(dir, `trap 'echo stopped > shutdown; exit 0' TERM; echo ready; while :; do sleep 1; done`,
		func(line string) {
			if strings.TrimSpace(line) == "ready" {
				ready <- struct{}{}
			}
		}, func(err error) { done <- err })
	if err != nil {
		t.Fatal(err)
	}
	defer term.StopCommand()
	select {
	case <-ready:
	case <-time.After(5 * time.Second):
		t.Fatal("no ready line")
	}
	term.StopCommand()
	term.StopCommand()
	select {
	case err := <-done:
		if !errors.Is(err, context.Canceled) {
			t.Fatal(err)
		}
	case <-time.After(6 * time.Second):
		t.Fatal("cleanup timed out")
	}
	if text, err := os.ReadFile(filepath.Join(dir, "shutdown")); err != nil || strings.TrimSpace(string(text)) != "stopped" {
		t.Fatal("supervisor did not receive SIGTERM", err)
	}
}
