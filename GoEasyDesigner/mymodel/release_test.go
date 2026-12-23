package mymodel

import (
	"encoding/json"
	"testing"
)

func TestLatestWailsRelease(t *testing.T) {
	var releases GithubJSONData
	if err := json.Unmarshal([]byte(`[
		{"tag_name":"electron-v1.0.0"},
		{"tag_name":"v3.0.0","draft":true},
		{"tag_name":"v2.0.0","prerelease":true},
		{"tag_name":"v1.0.0-rc.1"},
		{"tag_name":"v0.9.0"},
		{"tag_name":"v0.10.0"}
	]`), &releases); err != nil {
		t.Fatal(err)
	}
	for i := range releases {
		if err := json.Unmarshal([]byte(`[
			{"name":"GoEasyDesigner.exe","browser_download_url":"win"},
			{"name":"GoEasyDesigner_MacOS.zip","browser_download_url":"mac"},
			{"name":"extras.exe","browser_download_url":"other"}
		]`), &releases[i].Assets); err != nil {
			t.Fatal(err)
		}
	}
	if latestWailsRelease(nil) != nil || latestWailsRelease(releases[:4]) != nil {
		t.Fatal("empty feeds, Electron, drafts and prereleases are not Wails updates")
	}
	got := latestWailsRelease(releases)
	if got == nil || got.Version != "v0.10.0" || got.WinDownloadURL != "win" || got.MacDownloadURL != "mac" {
		t.Fatalf("wrong update %+v", got)
	}
	releases[5].Assets = releases[5].Assets[:1]
	if got := latestWailsRelease(releases); got == nil || got.Version != "v0.9.0" {
		t.Fatalf("incomplete release selected %+v", got)
	}
}
