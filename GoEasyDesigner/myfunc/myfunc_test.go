package myfunc

import (
	"net/http"
	"net/http/httptest"
	"reflect"
	"testing"
)

func TestPluginRequest(t *testing.T) {
	plugin := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		q := r.URL.Query()
		if r.URL.Path != "/myserver" || q.Get("file") != "事件 + 1.js" || q.Get("def") != "17" || q.Get("type") != "target" {
			t.Error(r.URL)
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer plugin.Close()
	if !E发送跳转代码到ide(plugin.URL, "C:\\示例\\事件 + 1.js", 17) {
		t.Fatal("plugin failed")
	}
}

func TestIDEArguments(t *testing.T) {
	line, col, ok := 计算跳转位置("let x = 2\r\n  中文.点击()", "点击")
	if !ok || line != 2 || col != 6 {
		t.Fatal(line, col, ok)
	}
	path := "/home/my project/事件.js"
	if args := ideCommand("vscode", path, line, col).Args; !reflect.DeepEqual(args, []string{"code", "-g", path + ":2:6"}) {
		t.Fatal(args)
	}
	if ideCommand("unknown", path, 1, 1) != nil {
		t.Fatal("unknown IDE")
	}
}
