"""Update paired Air Stick templates without replacing the desktop's native host.

Read the manifest-pinned RemoteLoopbackPageServer.swift on stdin. The surrounding
Swift server and the other desktop source adapters remain exactly as prepared.
"""
from pathlib import Path
import sys

BODY_BEFORE = r'''page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\">")'''
BODY_AFTER = r'''page.replacingOccurrences(of: "<body>", with: "<body data-hand-studio=\"true\" data-air-drums=\"\(drumsAvailable)\">")'''


def literal(text, name):
    start = '    private static let ' + name + ' = #"""\n'
    if text.count(start) != 1:
        raise ValueError(f'Expected one native {name} template.')
    before, _, remaining = text.partition(start)
    body, end, after = remaining.partition('\n"""#')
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
    original = target.read_text(encoding='utf-8')
    updated = original
    for name, body in (('page', page), ('script', script)):
        before, _, after = literal(updated, name)
        updated = before + body + after
    if updated.count(BODY_BEFORE) == 1 and BODY_AFTER not in updated:
        updated = updated.replace(BODY_BEFORE, BODY_AFTER)
    elif updated.count(BODY_AFTER) != 1 or BODY_BEFORE in updated:
        raise ValueError('Review the pinned server before exposing its Air Drums capability.')
    if updated != original:
        target.write_text(updated, encoding='utf-8')


if __name__ == '__main__':
    if len(sys.argv) != 2:
        raise SystemExit('Pass the copied RemoteLoopbackPageServer.swift path.')
    prepare(Path(sys.argv[1]), sys.stdin.read())
