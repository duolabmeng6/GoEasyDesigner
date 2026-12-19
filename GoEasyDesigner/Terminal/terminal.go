package Terminal

import (
	"bufio"
	"context"
	"errors"
	"io"
	"os/exec"
	"sync"
	"time"
)

type Terminal struct {
	mu       sync.Mutex
	cmd      *exec.Cmd
	stopping *time.Timer
}

func NewTerminal() *Terminal { return &Terminal{} }

// Start streams both output channels and calls done once after draining them.
func (t *Terminal) Start(dir, command string, line func(string), done func(error)) error {
	t.mu.Lock()
	defer t.mu.Unlock()
	if t.cmd != nil {
		return errors.New("已有命令在运行")
	}
	cmd := shell(command)
	cmd.Dir = dir
	stdout, err := cmd.StdoutPipe()
	if err != nil {
		return err
	}
	cmd.Stderr = cmd.Stdout
	if err = cmd.Start(); err != nil {
		stdout.Close()
		return err
	}
	t.cmd = cmd
	go func() {
		reader := bufio.NewReader(stdout)
		for {
			text, err := reader.ReadString('\n')
			if len(text) > 0 {
				line(decode(text))
			}
			if err != nil {
				if err != io.EOF {
					line(err.Error())
				}
				break
			}
		}
		err := cmd.Wait()
		t.mu.Lock()
		if t.stopping != nil {
			t.stopping.Stop()
			t.stopping = nil
			err = context.Canceled
		}
		t.cmd = nil
		t.mu.Unlock()
		done(err)
	}()
	return nil
}

func (t *Terminal) StopCommand() {
	t.mu.Lock()
	defer t.mu.Unlock()
	cmd := t.cmd
	if cmd == nil || t.stopping != nil {
		return
	}
	// wails3 dev owns separate process groups for the build and the application.
	// Give its signal handler time to shut down those groups before forcing exit.
	stop(cmd)
	t.stopping = time.AfterFunc(3*time.Second, func() {
		t.mu.Lock()
		defer t.mu.Unlock()
		if t.cmd == cmd {
			forceStop(cmd)
		}
	})
}
