'use strict';

const launcherHosts=new Set(['github.com','tihulu.github.io','unsplash.com']);

// Repertoire citations and user-imported source links leave the instrument in
// the system browser. They never navigate an Electron page or gain its access.
function externalLink(url, instrument=false) {
  if(typeof url!=='string' || url.length>2048)return false;
  try {
    const parsed=new URL(url),host=parsed.hostname;
    if(parsed.protocol!=='https:' || parsed.username || parsed.password || parsed.port)return false;
    if(launcherHosts.has(host))return true;
    if(!instrument || !host.includes('.') || /^[\d.]+$/.test(host))return false;
    if(/(^|\.)(localhost|local|internal|test|invalid)$/.test(host))return false;
    return host.split('.').every(part=>/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part));
  } catch {return false;}
}

module.exports={externalLink};
