// Package pagetests holds the tests that need both sides of the server at once: stored
// documents (sync 1.5) shown by the display code through the doorway, and compared with
// the export. They live here, and not with the storing packages, so that no storing
// package needs the display code even to build its tests (docs/START-HERE.md, "Storing
// and display"). The package has no code of its own.
package pagetests
