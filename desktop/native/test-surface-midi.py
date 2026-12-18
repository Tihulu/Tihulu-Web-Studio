# SPDX-License-Identifier: AGPL-3.0-or-later
"""Check the two CoreMIDI directions without starting real hardware."""
from contextlib import contextmanager
import json
from queue import Empty, Queue
import subprocess
import sys
from threading import Thread
import time


@contextmanager
def process(path):
    child = subprocess.Popen([path], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
    queue = Queue()
    def copy_lines():
        for line in child.stdout:
            queue.put(line)
        queue.put(None)
    Thread(target=copy_lines, daemon=True).start()
    def send(msg):
        child.stdin.write((json.dumps(msg) if isinstance(msg, dict) else msg) + '\n')
        child.stdin.flush()
    def expect(kind, *, timeout=8, **fields):
        deadline = time.monotonic() + timeout
        while True:
            try:
                line = queue.get(timeout=max(0, deadline-time.monotonic()))
            except Empty:
                raise AssertionError(f"{path} timed out waiting for {kind} {fields}") from None
            if line is None:
                raise AssertionError(f"{path} exited with {child.poll()} waiting for {kind}")
            value = json.loads(line)
            if value['type']==kind:
                assert all(value.get(k)==v for k,v in fields.items()), (value, fields)
                return value
    try:
        yield send, expect, queue, child.stdin.close
    finally:
        child.stdin.close()
        try:
            code = child.wait(timeout=5)
        except subprocess.TimeoutExpired:
            print("Timed out after EOF", path, "last events", list(queue.queue)[-4:], flush=True)
            child.kill()
            child.wait()
            raise
        assert code==0, (path, code)


production, dummy, fixture = sys.argv[1:]
note = dict(type='midi', port='tihulu-virtual-source', bytes=[159,60,5])
guard = dict(type='clickGuard', enabled=True)
for binary in [production, dummy]:
    with process(binary) as (send, expect, events, close_input):
        expect('ready')
        devices = expect('devices')
        expect('clickGuard', enabled=False, reason='off')
        expect('capture', active=False)
        send(dict(type='midiInput',port='tihulu-haptic-in'))
        with process(fixture) as (peer, receive, output, _):
            receive('peer')
            if binary==production:
                send(note)
                peer('send')
                receive('sent')
                time.sleep(.25)
                assert output.empty(), "MIDI sent while disarmed"
                while not events.empty():
                    assert json.loads(events.get())['type']!='midiIn', "MIDI accepted while disarmed"
                continue
            # Only the dummy class can pass this guard. Never arm production.
            assert devices.get("testDouble") is True
            # The dummy compiles out Accessibility requests and tap installation.
            send(guard)
            expect('clickGuard', enabled=False, reason='inactive')
            send(dict(type='start'))
            expect('capture', active=True)
            send(dict(guard, enabled=1))
            expect('clickGuard', enabled=False)
            send(guard)
            expect('clickGuard', enabled=True, reason='on')
            send(dict(guard, enabled=False))
            expect('clickGuard', enabled=False, reason='off')
            send(guard)
            expect('clickGuard', enabled=True)
            send(dict(type='rescan'))
            expect('clickGuard', enabled=False)
            expect('capture', active=True)
            send(guard)
            expect('clickGuard', enabled=True)
            peer('send')
            receive('sent')
            expect('midiIn', port='tihulu-haptic-in', bytes=[147,65,59])
            expect('midiIn', port='tihulu-haptic-in', bytes=[131,65,0])
            send(note)
            receive('out', bytes=note['bytes'])
            for cc, value in [(10,4),(11,0),(74,62),(91,110)]:
                change=dict(note, bytes=[191,cc,value])
                send(change)
                receive('out', bytes=change['bytes'])
            send(dict(type='panic'))
            expect('clickGuard', enabled=False)
            receive('out', bytes=[143,60,0])
            for reset in [[191,64,0],[191,123,0],[191,120,0],[191,1,0],[239,0,64]]:
                receive('out', bytes=reset)
            for cc, value in [(10,64),(11,127),(74,127),(91,0)]:
                receive('out', bytes=[191,cc,value])
            send(dict(type='heartbeat'))
            send(guard)
            expect('clickGuard', enabled=True)
            send(note)
            receive('out', bytes=note['bytes'])
            expect('clickGuard', enabled=False, reason='timeout')
            expect('capture', active=False)
            receive('out', bytes=[143,60,0])
            for reset in [[191,64,0],[191,123,0],[191,120,0],[191,1,0],[239,0,64]]:
                receive('out', bytes=reset)
            # Disconnect with a held note while the independent peer is still
            # listening. Require a real CoreMIDI note-off before process exit.
            send(dict(type='start'))
            expect('clickGuard', enabled=False)
            expect('capture', active=True)
            send(guard)
            expect('clickGuard', enabled=True)
            send(note)
            receive('out', bytes=note['bytes'])
            close_input()
            expect('clickGuard', enabled=False)
            receive('out', bytes=[143,60,0])
print("Surface disarmed gate, click guard, virtual MIDI ingress/egress, panic, heartbeat and EOF release passed.")
