package main

import (
	"embed"
	"log"
	"os"
	"strings"

	"github.com/duolabmeng6/GoEasyDesigner/GoEasyDesigner/mymodel"
	"github.com/wailsapp/wails/v3/pkg/application"
)

//go:embed all:frontend/dist
var assets embed.FS

func main() {
	if len(os.Args) == 3 && os.Args[1] == "--create-demo" {
		if err := createWindowProject(os.Args[2], "hello"); err != nil {
			log.Fatal(err)
		}
		return
	}
	service, err := NewApp()
	if err != nil {
		log.Fatal(err)
	}
	if len(os.Args) > 1 {
		service.S设计文件路径 = strings.TrimPrefix(os.Args[1], "文件路径=")
	}
	if len(os.Args) > 2 {
		service.IDE插件端口号 = strings.TrimPrefix(os.Args[2], "port=")
	}
	app := application.New(application.Options{
		Name:       "GoEasyDesigner",
		Services:   []application.Service{application.NewService(service)},
		Assets:     application.AssetOptions{Handler: application.BundledAssetFileServer(assets)},
		Mac:        application.MacOptions{ApplicationShouldTerminateAfterLastWindowClosed: true},
		OnShutdown: service.close,
	})
	app.Window.NewWithOptions(application.WebviewWindowOptions{
		Title: "GoEasyDesigner 窗口设计师 " + mymodel.Version,
		Width: 1280, Height: 768, URL: "/",
	})
	if err := app.Run(); err != nil {
		log.Fatal(err)
	}
}
