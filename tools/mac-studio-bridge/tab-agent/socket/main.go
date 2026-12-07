// SPDX-License-Identifier: AGPL-3.0-or-later
// The signed Mac app supervises this loopback transport. Private stdio carries
// JSON lines tagged with the session ID so stale events cannot enter a new tab.
package main

import (
	"bufio"
	"encoding/json"
	"errors"
	"io"
	"log"
	"net"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/gorilla/websocket"
)

const (
	address     = "127.0.0.1:47631"
	origin      = "https://tihulu.github.io"
	subprotocol = "tihulu-studio-v1"
	lease       = 3 * time.Second
)

type packet struct {
	Session uint64          `json:"session"`
	Link    string          `json:"link,omitempty"`
	Command json.RawMessage `json:"command,omitempty"`
	Event   json.RawMessage `json:"event,omitempty"`
}
type session struct {
	id     uint64
	socket *websocket.Conn
	events chan json.RawMessage
	done   chan struct{}
}

type studio struct {
	mu       sync.Mutex
	active   *session
	sequence uint64
	output   *json.Encoder
}

func allowedOrigin(r *http.Request) bool {
	values := r.Header.Values("Origin")
	return len(values) == 1 && values[0] == origin
}

var upgrade = websocket.Upgrader{
	Subprotocols: []string{subprotocol}, CheckOrigin: allowedOrigin, HandshakeTimeout: lease,
}

func (s *studio) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodGet || r.Host != address || r.RequestURI != "/studio" {
		http.NotFound(w, r)
		return
	}
	if !allowedOrigin(r) {
		http.Error(w, "Forbidden", http.StatusForbidden)
		return
	}
	offered := websocket.Subprotocols(r)
	if len(offered) != 1 || offered[0] != subprotocol {
		http.Error(w, "Expected studio protocol", http.StatusBadRequest)
		return
	}

	s.mu.Lock()
	if s.active != nil {
		s.mu.Unlock()
		http.Error(w, "Another studio tab is connected", http.StatusConflict)
		return
	}
	conn, err := upgrade.Upgrade(w, r, nil)
	if err != nil {
		s.mu.Unlock()
		return
	}
	s.sequence++
	client := &session{id: s.sequence, socket: conn, events: make(chan json.RawMessage, 64), done: make(chan struct{})}
	s.active = client
	s.mu.Unlock()

	// Only this handler writes to stdout, including the close marker before making
	// another owner eligible. That preserves the order of release and re-arm.
	defer func() {
		conn.Close()
		close(client.done)
		_ = s.output.Encode(packet{Session: client.id, Link: "closed"})
		s.mu.Lock()
		s.active = nil
		s.mu.Unlock()
	}()
	conn.SetReadLimit(8192)
	_ = conn.SetReadDeadline(time.Now().Add(lease))
	if err = s.output.Encode(packet{Session: client.id, Link: "open"}); err != nil {
		return
	}
	go func() {
		for {
			select {
			case event := <-client.events:
				_ = conn.SetWriteDeadline(time.Now().Add(lease))
				if conn.WriteMessage(websocket.TextMessage, event) != nil {
					conn.Close()
					return
				}
			case <-client.done:
				return
			}
		}
	}()

	for {
		messageType, data, err := conn.ReadMessage()
		if err != nil || messageType != websocket.TextMessage {
			return
		}
		var message struct {
			Type string `json:"type"`
		}
		if json.Unmarshal(data, &message) != nil || message.Type == "" {
			return
		}
		switch message.Type {
		case "ping":
			_ = conn.SetReadDeadline(time.Now().Add(lease))
		case "stop":
			return
		case "start", "panic", "haptic", "hapticTone", "hapticGain":
		default:
			continue
		}
		if s.output.Encode(packet{Session: client.id, Command: data}) != nil {
			return
		}
	}
}

func (s *studio) readParent(input io.Reader) {
	scan := bufio.NewScanner(input)
	scan.Buffer(make([]byte, 4096), 65536)
	for scan.Scan() {
		var p packet
		if json.Unmarshal(scan.Bytes(), &p) != nil {
			return
		}
		s.mu.Lock()
		client := s.active
		s.mu.Unlock()
		if client == nil || p.Session != client.id {
			continue
		}
		if p.Link == "close" {
			client.socket.Close()
			continue
		}
		if len(p.Event) == 0 {
			continue
		}
		select {
		case client.events <- p.Event:
		default:
			// On backpressure, release the owner instead of losing note-off edges.
			client.socket.Close()
		}
	}
}

func main() {
	listener, err := net.Listen("tcp4", address)
	if err != nil {
		log.Fatal(err)
	}
	s := &studio{output: json.NewEncoder(os.Stdout)}
	server := &http.Server{Handler: s, ReadHeaderTimeout: lease, MaxHeaderBytes: 8192}
	go func() {
		s.readParent(os.Stdin)
		// The parent may have quit. Hijacked WebSockets also close when main exits.
		_ = server.Close()
	}()
	if err := server.Serve(listener); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatal(err)
	}
}
