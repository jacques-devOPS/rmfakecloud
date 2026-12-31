package fs

// The web app's look and layout per user (LAB step 5g): the settings the UI lab hands to
// the app (one theme and a layout per kind of screen), in
// <data>/users/<user id>/.ui-settings.json, so every browser and device of the user shows
// them. Outside the library: never synced, the tablet never sees it. The server keeps the
// file as given (a JSON object, at most MaxUISettings bytes); the web app checks every
// value when it reads it (ui/src/layout/schema.js, cleanSettings).

import (
	"errors"
	"os"
	"path/filepath"
	"sync"

	"github.com/ddvk/rmfakecloud/internal/common"
)

const uiSettingsFile = ".ui-settings.json"

// MaxUISettings is the largest settings file kept, in bytes
const MaxUISettings = 256 * 1024

var uiSettingsMu sync.Mutex

func (fs *FileSystemStorage) uiSettingsPath(uid string) string {
	return filepath.Join(fs.getUserPath(uid), uiSettingsFile)
}

// GetUISettings gives the user's web settings as kept; ok is false when none are
func (fs *FileSystemStorage) GetUISettings(uid string) (data []byte, ok bool, err error) {
	uiSettingsMu.Lock()
	defer uiSettingsMu.Unlock()
	b, err := os.ReadFile(fs.uiSettingsPath(uid))
	if errors.Is(err, os.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return b, true, nil
}

// SetUISettings keeps the user's web settings, replacing the file in one step
func (fs *FileSystemStorage) SetUISettings(uid string, data []byte) error {
	if len(data) == 0 || len(data) > MaxUISettings {
		return errors.New("ui settings: empty or too large")
	}
	uiSettingsMu.Lock()
	defer uiSettingsMu.Unlock()
	if err := os.MkdirAll(fs.getUserPath(uid), 0700); err != nil {
		return err
	}
	return common.WriteFileSafely(fs.uiSettingsPath(uid), data, 0600)
}
