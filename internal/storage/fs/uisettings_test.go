package fs

import (
	"os"
	"path/filepath"
	"testing"
)

// LAB step 5g: the web app's settings per user, outside the library

func TestUISettingsFile(t *testing.T) {
	s, uid := newLibrary(t)
	if _, ok, err := s.GetUISettings(uid); ok || err != nil {
		t.Fatalf("none yet: %v %v", ok, err)
	}
	if err := s.SetUISettings(uid, []byte(`{"use":"lab"}`)); err != nil {
		t.Fatal(err)
	}
	b, ok, err := s.GetUISettings(uid)
	if !ok || err != nil || string(b) != `{"use":"lab"}` {
		t.Fatalf("read back: %s %v %v", b, ok, err)
	}
	if _, err := os.Stat(s.uiSettingsPath(uid)); err != nil {
		t.Fatal("not in the user's folder: ", err)
	}
	if err := s.SetUISettings(uid, make([]byte, MaxUISettings+1)); err == nil {
		t.Fatal("too large accepted")
	}
	// a user id with a path in it stays in the users' folder
	if err := s.SetUISettings("../../evil", []byte(`{}`)); err != nil {
		t.Fatal(err)
	}
	if _, err := os.Stat(filepath.Join(s.Cfg.DataDir, "..", "evil", uiSettingsFile)); err == nil {
		t.Fatal("written outside the users' folder")
	}
}
