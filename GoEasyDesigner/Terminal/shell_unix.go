//go:build darwin || linux

package Terminal

import (
	"os/exec"
	"syscall"
)

func shell(command string) *exec.Cmd {
	cmd := exec.Command("/bin/sh", "-c", command)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	return cmd
}
func stop(cmd *exec.Cmd)      { syscall.Kill(-cmd.Process.Pid, syscall.SIGTERM) }
func forceStop(cmd *exec.Cmd) { syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL) }
func decode(s string) string  { return s }
