'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
if (process.platform === 'darwin') {
  const bin = path.join(__dirname, 'bin');
  fs.mkdirSync(bin, { recursive: true });
  const sdk = execFileSync('xcrun', ['--sdk', 'macosx', '--show-sdk-path'], { encoding: 'utf8' }).trim();
  const targets = ['arm64', 'x86_64'].map(arch => {
    const target = path.join(bin, 'speech-' + arch);
    execFileSync('xcrun', ['swiftc', '-sdk', sdk, '-swift-version', '5', '-O', '-target', arch + '-apple-macos12.0', 'Speech.swift',
      '-Xlinker', '-sectcreate', '-Xlinker', '__TEXT', '-Xlinker', '__info_plist', '-Xlinker', 'Info.plist', '-o', target],
    { cwd: __dirname, stdio: 'inherit' });
    return target;
  });
  const output = path.join(bin, 'tihulu-speech');
  execFileSync('xcrun', ['lipo', '-create', ...targets, '-output', output]);
  execFileSync('codesign', ['--force', '--sign', '-', output], { stdio: 'inherit' });
  targets.forEach(target => fs.unlinkSync(target));
}
