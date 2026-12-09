'use strict';
const path=require('node:path');
const fs=require('node:fs/promises');
const {pathToFileURL}=require('node:url');
const type={'.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.css':'text/css','.json':'application/json','.html':'text/html; charset=utf-8'};
const origin='tihulu://studio';
function resolveStudio(request,root) {
  const url=new URL(request);
  if(url.host!=='studio' || url.protocol!=='tihulu:')return null;
  let pathname;
  try {pathname=decodeURIComponent(url.pathname);}catch{return null;}
  if(pathname.includes('\\') || pathname.includes('\0') || pathname.split('/').includes('..'))return null;
  if(pathname.endsWith('/'))pathname+='index.html';
  const resolved=path.resolve(root,'.'+pathname);
  return resolved.startsWith(root+path.sep)?resolved:null;
}
async function install(protocol,net,root,language) {
  protocol.handle('tihulu',async request=>{
    const url=new URL(request.url);
    const file=resolveStudio(request.url,root);
    if(!file || request.method!=='GET')return new Response(null,{status:404});
    const code=language();
    try {
      if(url.pathname==='/_desktop/language.js')return new Response(await fs.readFile(path.join(__dirname,'studio-language.js')),{headers:{'Content-Type':'text/javascript'}});
      if(url.pathname==='/_desktop/settings.js')return new Response('localStorage.setItem("tihulu.desktop.language",'+JSON.stringify(code)+');',{headers:{'Content-Type':'text/javascript','Cache-Control':'no-store'}});
      const ext=path.extname(file).toLowerCase();
      if(ext==='.html') {
        const html=(await fs.readFile(file,'utf8')).replace(/<head\b[^>]*>/i,'$&<script src="/_desktop/settings.js"></script>')
          .replace(/<\/body>/i,'<script src="/_desktop/language.js"></script></body>');
        return new Response(html,{headers:{'Content-Type':type[ext],'Cache-Control':'no-store'}});
      }
      const result=await net.fetch(pathToFileURL(file).href);
      if(!type[ext])return result;
      return new Response(result.body,{headers:{'Content-Type':type[ext]}});
    }catch{return new Response('Asset unavailable',{status:404});}
  });
}
module.exports={origin,resolveStudio,install};
