package Terminal

import (
	"github.com/duolabmeng6/goefun/ecore"
	"os/exec"
	"strconv"
	"syscall"
	"unicode/utf8"
)

func shell(command string) *exec.Cmd {
	cmd := exec.Command("cmd.exe", "/D", "/C", command)
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	return cmd
}
func stop(cmd *exec.Cmd) {
	kill := exec.Command("taskkill.exe", "/T", "/F", "/PID", strconv.Itoa(cmd.Process.Pid))
	kill.SysProcAttr = &syscall.SysProcAttr{HideWindow: true}
	if kill.Run() != nil {
		cmd.Process.Kill()
	}
}
func forceStop(cmd *exec.Cmd) { _ = cmd.Process.Kill() }
func decode(s string) string {
	if utf8.ValidString(s) {
		return s
	}
	return ecore.E文本编码转换(s, "", "utf8")
}
