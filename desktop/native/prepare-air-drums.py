"""Update paired Air Stick templates without replacing the desktop's native host.

Read the manifest-pinned RemoteLoopbackPageServer.swift on stdin. The surrounding
Swift server and the other desktop source adapters remain exactly as prepared.
"""
from pathlib import Path
import sys

BODY_BEFORE = r'''page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\">")'''
BODY_AFTER = r'''page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\" data-air-drums=\"\(drumsAvailable)\">")'''


def literal(text, name):
    marker = '    private static let ' + name + ' = #"""'
    if text.count(marker + '\n') + text.count(marker + '\r\n') != 1:
        raise ValueError(f'Expected one native {name} template.')
    newline = '\r\n' if marker + '\r\n' in text else '\n'
    start = marker + newline
    before, _, remaining = text.partition(start)
    body, end, after = remaining.partition(newline + '"""#')
    if not end:
        raise ValueError(f'Incomplete native {name} template.')
    return before + start, body, end + after


def prepare(target, source):
    page = literal(source, 'page')[1]
    script = literal(source, 'script')[1]
    for value in ('id="airStickSensitivity"', 'id="airStickResponse"', 'Natural rebound', 'Quiet reset'):
        if value not in page:
            raise ValueError(f'The pinned Air Stick page is missing {value}.')
    for value in ('await import("/gesture/drums.mjs")',
                  'document.body?.dataset?.airDrums==="true"',
                  'new AirDrumGesture(stickThreshold,{response:stickResponse})',
                  'now-stickLast<150||drumBusy()', 'now-stickPulseAt>=80',
                  '__REMOTE_ORIGIN__', '__REMOTE_SOCKET__', '__GROUP_NEUTRAL__'):
        if value not in script:
            raise ValueError(f'The pinned Air Stick detector/transport requires review: {value}.')
    # Text-mode I/O can rewrite every host line ending on Windows. Keep the
    # surrounding Swift bytes and use each template's existing newline style.
    original = target.read_bytes().decode('utf-8')
    updated = original
    for name, body in (('page', page), ('script', script)):
        before, _, after = literal(updated, name)
        newline = '\r\n' if before.endswith('\r\n') else '\n'
        updated = before + body.replace('\r\n', '\n').replace('\n', newline) + after
    if updated.count(BODY_BEFORE) == 1 and BODY_AFTER not in updated:
        updated = updated.replace(BODY_BEFORE, BODY_AFTER)
    elif updated.count(BODY_AFTER) != 1 or BODY_BEFORE in updated:
        raise ValueError('Review the pinned server before exposing its Air Drums capability.')
    if updated != original:
        target.write_bytes(updated.encode('utf-8'))


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Pass the copied RemoteLoopbackPageServer.swift path.')
    prepare(Path(sys.argv[1]), sys.stdin.buffer.read().decode('utf-8'))
