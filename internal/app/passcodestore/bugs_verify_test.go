package passcodestore

import (
	"testing"
	"time"

	"github.com/ddvk/rmfakecloud/internal/messages"
)

func req(id string) messages.PasscodeReset {
	now := time.Now()
	return messages.PasscodeReset{RequestID: id, Created: now, Expires: now.Add(ResetTTL)}
}

// #136 item 6: another account must not take over an existing request.
func TestBug136_CreateCannotTakeOverOtherUsersRequest(t *testing.T) {
	s := NewInMemory()
	if err := s.Create("alice", req("r1")); err != nil {
		t.Fatal(err)
	}
	err := s.Create("mallory", req("r1"))
	item, _ := s.Get("r1")
	if err == nil || item.UID != "alice" {
		t.Errorf("second Create by another user: err=%v, owner now %q (want an error and owner alice)", err, item.UID)
	}
}

// #133 item 8: approving an already approved request must be refused.
func TestBug133_ApproveTwiceRefused(t *testing.T) {
	s := NewInMemory()
	if err := s.Create("alice", req("r1")); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Approve("alice", "r1"); err != nil {
		t.Fatal(err)
	}
	if _, err := s.Approve("alice", "r1"); err == nil {
		t.Error("second Approve succeeded; the tablet would be notified twice")
	}
}
