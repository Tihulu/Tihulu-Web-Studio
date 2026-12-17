"""Expose only the pinned sample files to the native Hand and Gamepad shells."""
from pathlib import Path
import re
import sys


def change(path, old, new):
    text = path.read_text()
    if text.count(old) != 1:
        raise ValueError(f'Native resource adapter needs review in {path.name}: {old[:55]}')
    path.write_text(text.replace(old, new))


def install(instruments, server):
    paths = []
    for location in ('shared/samples-pro', 'shared/drum-samples', 'scale-piano/samples'):
        for sample in sorted((instruments / location).rglob('*')):
            if sample.suffix not in ('.flac', '.bin'):
                continue
            relative = sample.relative_to(instruments)
            if not all(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*', part) for part in relative.parts):
                raise ValueError(f'Unsupported sample URL {relative}')
            if sample.is_symlink() or not sample.is_file() or sample.stat().st_size == 0:
                raise ValueError(f'Invalid sample resource {relative}')
            paths.append('/' + relative.as_posix())
    if not any(path.startswith('/shared/samples-pro/') for path in paths):
        raise ValueError('Missing studio sample packs')
    # Generate a fixed allowlist in the copied Swift build. The existing
    # authority, method and content-length checks still cover every request.
    router = server.parent.parent / 'NoSpeakerCore' / 'RemotePageRequest.swift'
    change(router, 'studioWorldScales, studioSharedSong(String), rejected', 'studioWorldScales, studioSharedSong(String), studioSample(String), rejected')
    anchor = '    public static let maximumBytes = 8192'
    literals = ',\n'.join('        "' + path + '"' for path in paths)
    change(router, anchor, '    private static let studioSamples: Set<String> = [\n' +
           literals + '\n    ]\n' + anchor)
    anchor = '            if fields[1].hasPrefix("/gesture/"),'
    change(router, anchor, '''            if Self.studioSamples.contains(fields[1]) {
                asset = .studioSample(String(fields[1].dropFirst()))
            } else if fields[1].hasPrefix("/gesture/"),''')
    anchor = '            case .studioWorldScales:'
    change(server, anchor, '''            case .studioSample(let name):
                guard let root = Bundle.main.resourceURL,
                      let data = try? Data(contentsOf: root.appendingPathComponent(name), options: .mappedIfSafe)
                else { self.close(id); return }
                self.respond(id, body: data, type: name.hasSuffix(".flac") ? "audio/flac" : "application/octet-stream", handStudio: true)
''' + anchor)
    print(f'Prepared {len(paths)} exact studio sample paths for local playback.')


if __name__ == '__main__':
    install(*(Path(arg).resolve() for arg in sys.argv[1:]))
