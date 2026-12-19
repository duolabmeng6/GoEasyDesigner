package main

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"regexp"

	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/Terminal"
	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/internal/project"
	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/myfunc"
	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/mymodel"

	"github.com/duolabmeng6/goefun/ecore"
	"github.com/wailsapp/wails/v3/pkg/application"
)

// App struct
type App struct {
	terminal *Terminal.Terminal
	IDE插件端口号 string
	S设计文件路径  string
	文件监视     *mymodel.E文件监视模块
}

func NewApp() (*App, error) {
	watcher, err := mymodel.New文件监视模块()
	if err != nil {
		return nil, err
	}
	go watcher.E开始()
	return &App{terminal: Terminal.NewTerminal(), 文件监视: watcher}, nil
}
func (a *App) close() { a.terminal.StopCommand(); a.文件监视.E停止() }

func (a *App) E取配置信息() string {
	data := map[string]string{
		"IDE插件端口号": a.IDE插件端口号,
		"设计文件路径":   a.S设计文件路径,
		"Version":  mymodel.Version,
	}
	return ecore.E到文本(data)
}

func (a *App) E保存(设计文件路径 string, 保存内容 string) error {
	return os.WriteFile(设计文件路径, []byte(保存内容), 0644)
}
func (a *App) E发送跳转代码到ide(插件URL地址 string, 窗口事件文件路径 string, 跳转位置 int) bool {
	return myfunc.E发送跳转代码到ide(插件URL地址, 窗口事件文件路径, 跳转位置)
}
func (a *App) E发送跳转代码到ide_命令行方式(ide string, 文件路径 string, 跳转字符串 string) bool {
	return myfunc.E发送跳转代码到ide_命令行方式(ide, 文件路径, 跳转字符串)
}
func (a *App) E打开文件对话框() string {
	result, err := application.Get().Dialog.OpenFile().SetTitle("打开文件").PromptForSingleSelection()
	if err != nil {
		return ""
	}
	return result
}
func (a *App) E保存件对话框() string {
	result, err := application.Get().Dialog.SaveFileWithOptions(&application.SaveFileDialogOptions{Title: "保存文件", Filename: "design.json"}).PromptForSingleSelection()
	if err != nil {
		return ""
	}
	return result
}
func (a *App) E读入文件(文件路径 string) (string, error) {
	data, err := os.ReadFile(文件路径)
	return string(data), err
}

func (a *App) E文件枚举(目录 string) []string {
	files := []string{}
	_ = ecore.E文件枚举(目录, ".js|.json", &files, true, false)
	return files
}

func (a *App) E项目根目录(path string) string {
	return project.Root(path)
}

func (a *App) E运行命令(项目根目录 string, 执行命令 string) string {
	command, err := project.Command(项目根目录, 执行命令)
	if err != nil {
		return err.Error()
	}
	emit := func(text string) { application.Get().Event.Emit("运行命令", text) }
	err = a.terminal.Start(项目根目录, command, func(line string) { emit(ansi.ReplaceAllString(line, "")) }, func(err error) {
		switch {
		case errors.Is(err, context.Canceled):
			emit("命令已停止")
		case err != nil:
			emit("命令失败 " + err.Error())
		default:
			emit("命令已完成")
		}
		application.Get().Event.Emit("命令结束")
	})
	if err != nil {
		return err.Error()
	}
	return ""
}

// Remove terminal colours and OSC 8 hyperlink escape sequences from CLI logs.
var ansi = regexp.MustCompile(`\x1b(?:\[[0-9;]*m|\]8;[^\x07\x1b]*(?:\x07|\x1b\\))`)

func (a *App) E停止命令() string {
	a.terminal.StopCommand()
	return "停止命令成功"
}

func (a *App) E检查更新() string {
	if myfunc.E是否为macOS系统() {
		mymodel.E检查更新_Mac()
	}
	if myfunc.E是否为window系统() {
		mymodel.E检查更新_window()
	}
	return "检查更新"
}

func (a *App) E取文件修改时间(文件路径 string) string {
	// 获取文件最新的修改时间
	文件信息, err := os.Stat(文件路径)
	if err != nil {
		return ""
	}
	//转换为时间戳
	时间戳 := 文件信息.ModTime().UnixNano()
	return fmt.Sprintf("%d", 时间戳)
}

func (a *App) E添加文件监视(文件路径 string) error {
	return a.文件监视.E添加监视文件(文件路径, func(path string) {
		application.Get().Event.Emit("文件被修改", path)
	})
}
func (a *App) E清空文件监视() error { return a.文件监视.E清空() }

func (a *App) E打开选择文件夹对话框() string {
	result, err := application.Get().Dialog.OpenFile().CanChooseFiles(false).CanChooseDirectories(true).SetTitle("选择文件夹").PromptForSingleSelection()
	if err != nil {
		return ""
	}
	return result
}
func (a *App) E取当前目录() string {
	dir, _ := os.UserHomeDir()
	return filepath.ToSlash(dir)
}

func (a *App) E下载github项目(github项目地址 string, 保存目录 string) string {
	var err error
	if github项目地址 == "wails3" || github项目地址 == "hello" {
		err = createWindowProject(保存目录, github项目地址)
	} else {
		err = mymodel.E下载github项目(github项目地址, 保存目录)
	}
	if err != nil {
		return err.Error()
	}

	return "success"
}

func (a *App) E文件是否存在(路径 string) bool {
	return ecore.E文件是否存在(路径)
}

func (a *App) E搜索文件(路径 string, 文件名 string) []string {
	files := []string{}
	ecore.E文件枚举(路径, 文件名, &files, true, true)
	return files
}
