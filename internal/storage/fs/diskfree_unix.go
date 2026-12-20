//go:build unix

package fs

import "syscall"

// diskFreeShare reads the share of the disk holding path that is free
func diskFreeShare(path string) (float64, bool) {
	var s syscall.Statfs_t
	if err := syscall.Statfs(path, &s); err != nil || s.Blocks == 0 {
		return 0, false
	}
	return float64(s.Bavail) / float64(s.Blocks), true
}
