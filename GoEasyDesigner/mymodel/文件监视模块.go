package mymodel

import (
	"errors"
	"log"
	"path/filepath"
	"sync"

	"github.com/fsnotify/fsnotify"
)

// Watch parent directories so atomic editor saves (rename over the file) work too.
type E文件监视模块 struct {
	watcher *fsnotify.Watcher
	mu      sync.Mutex
	files   map[string]func(string)
	dirs    map[string]int
}

func New文件监视模块() (*E文件监视模块, error) {
	w, err := fsnotify.NewWatcher()
	if err != nil {
		return nil, err
	}
	return &E文件监视模块{watcher: w, files: make(map[string]func(string)), dirs: make(map[string]int)}, nil
}

func (m *E文件监视模块) E开始() error {
	for {
		select {
		case e, ok := <-m.watcher.Events:
			if !ok {
				return nil
			}
			if e.Op&(fsnotify.Write|fsnotify.Create) == 0 {
				continue
			}
			m.mu.Lock()
			handle := m.files[e.Name]
			m.mu.Unlock()
			if handle != nil {
				handle(e.Name)
			}
		case err, ok := <-m.watcher.Errors:
			if !ok {
				return nil
			}
			log.Print(err)
		}
	}
}
func (m *E文件监视模块) E停止() error { return m.watcher.Close() }
func (m *E文件监视模块) E清空() error {
	m.mu.Lock()
	defer m.mu.Unlock()
	var result error
	for dir := range m.dirs {
		result = errors.Join(result, m.watcher.Remove(dir))
	}
	clear(m.dirs)
	clear(m.files)
	return result
}
func (m *E文件监视模块) E添加监视文件(path string, fn func(string)) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	path = filepath.Clean(path)
	dir := filepath.Dir(path)
	if m.dirs[dir] == 0 {
		if err := m.watcher.Add(dir); err != nil {
			return err
		}
	}
	if _, ok := m.files[path]; !ok {
		m.dirs[dir]++
	}
	m.files[path] = fn
	return nil
}
func (m *E文件监视模块) E删除监视文件(path string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	path = filepath.Clean(path)
	if _, ok := m.files[path]; !ok {
		return nil
	}
	delete(m.files, path)
	dir := filepath.Dir(path)
	m.dirs[dir]--
	if m.dirs[dir] > 0 {
		return nil
	}
	delete(m.dirs, dir)
	return m.watcher.Remove(dir)
}
