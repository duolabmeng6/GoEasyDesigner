package mymodel

import (
	"os"
	"path/filepath"
	"testing"
	"time"
)

func TestWatchReplacement(t *testing.T) {
	m, err := New文件监视模块()
	if err != nil {
		t.Fatal(err)
	}
	defer m.E停止()
	go m.E开始()
	file := filepath.Join(t.TempDir(), "event.js")
	events := make(chan string, 4)
	if err = m.E添加监视文件(file, func(s string) { events <- s }); err != nil {
		t.Fatal(err)
	}
	for i := 0; i < 2; i++ {
		if err = os.WriteFile(file+".tmp", []byte("hello"), 0600); err != nil {
			t.Fatal(err)
		}
		if err = os.Rename(file+".tmp", file); err != nil {
			t.Fatal(err)
		}
		select {
		case name := <-events:
			if name != file {
				t.Fatal(name)
			}
		case <-time.After(3 * time.Second):
			t.Fatal("no change event")
		}
	}
	if err = m.E清空(); err != nil {
		t.Fatal(err)
	}
}
