'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {externalLink}=require('../src/external-links.cjs');

test('bundled instruments can open song citations while launcher navigation stays bounded',()=>{
  for(const url of ['https://akorlar.com/zombie','https://tabs.ultimate-guitar.com/tab/123',
    'https://www.fender.com/articles/songs/zombie','https://songbpm.com/@the-cranberries/zombie',
    'https://konservatoriya.az/?p=1']) {
    assert.equal(externalLink(url,true),true,url);
    assert.equal(externalLink(url),false,url);
  }
  assert.equal(externalLink('https://github.com/Tihulu/Tihulu-Web-Studio/issues/new?title=Song'),true);
  assert.equal(externalLink('https://tihulu.github.io/'),true);
});

test('source links reject local, privileged and credential-bearing destinations',()=>{
  for(const url of ['http://akorlar.com/test','file:///etc/passwd','javascript:alert(1)',
    'https://127.0.0.1/','https://[::1]/','https://2130706433/','https://localhost/',
    'https://device.local/','https://app.internal/','https://git.test/',
    'https://user:secret@akorlar.com/','https://akorlar.com:8443/','https://-bad.com/',
    'https://akorlar.com/'+ 'a'.repeat(2048)])assert.equal(externalLink(url,true),false,url);
});
