package hub

import (
	"testing"

	"github.com/ddvk/rmfakecloud/internal/messages"
)

// #128: a client whose connection is closing must not stop delivery to the
// user's other clients. Map order is random, so the check runs many times.
func TestBug128_ClosingClientDoesNotStopDelivery(t *testing.T) {
	missed := 0
	for i := 0; i < 100; i++ {
		dying := &wsClient{uid: "u", deviceID: "a", notifications: make(chan *messages.WsMessage), done: make(chan struct{})}
		close(dying.done) // connection closing; its queue is not being read
		live := &wsClient{uid: "u", deviceID: "b", notifications: make(chan *messages.WsMessage, 1), done: make(chan struct{})}
		h := &Hub{userClients: map[string]map[*wsClient]bool{"u": {dying: true, live: true}}}

		h.send(notification{msg: &messages.WsMessage{}, uid: "u", from: "web"})

		select {
		case <-live.notifications:
		default:
			missed++
		}
	}
	if missed > 0 {
		t.Errorf("live device missed the notification in %d of 100 runs", missed)
	}
}
