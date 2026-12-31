//go:build !unix

package fs

// diskFreeShare cannot read the free space here: the disk guard does nothing
func diskFreeShare(string) (float64, bool) { return 0, false }
