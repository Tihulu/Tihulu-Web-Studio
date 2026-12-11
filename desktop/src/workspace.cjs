'use strict';
const paths=Object.freeze({piano:'scale-piano/',gamepad:'gamepad-studio/',pocket:'mobile-studio/',hand:'camera/',drums:'camera/drums.html',stage:'?view=stage'});
const ids=[...Object.keys(paths),'mac','dictation','connect'];
const names={piano:'Scale Piano',gamepad:'Gamepad Studio',pocket:'Pocket Studio',hand:'Hand Studio',drums:'Air Drums',stage:'Performance Studio',mac:'Mac Hardware Studio',dictation:'Dictation',connect:'Connections'};
function normalizePrefs(raw={}) {
  const language=['en','tr','de'].includes(raw?.language)?raw.language:'en';
  const entries=raw?.layout;
  return {language,layout:Array.isArray(entries)?entries.filter((r,i)=>r && ids.includes(r.id) &&
    entries.findIndex(item=>item?.id===r.id)===i).map(r=>({id:r.id,bounds:r.bounds,pinned:r.pinned===true})):null};
}
function fit(bounds,area) {
  const finite=(v,f)=>Number.isFinite(v)?Math.round(v):f;
  const width=Math.min(area.width,Math.max(360,finite(bounds?.width,1020)));
  const height=Math.min(area.height,Math.max(280,finite(bounds?.height,780)));
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  return {width,height,x:clamp(finite(bounds?.x,area.x+(area.width-width)/2),area.x,area.x+area.width-width),
    y:clamp(finite(bounds?.y,area.y+(area.height-height)/2),area.y,area.y+area.height-height)};
}
function tileRects(count,area) {
  if(!count)return [];
  const cols=Math.ceil(Math.sqrt(count*area.width/area.height));
  const ncols=Math.min(count,cols), rows=Math.ceil(count/ncols);
  return Array.from({length:count},(_,i)=>{
    const row=Math.floor(i/ncols), rowSize=Math.min(ncols,count-row*ncols), col=i%ncols;
    const x=Math.round(col*area.width/rowSize), y=Math.round(row*area.height/rows);
    return {x:area.x+x,y:area.y+y,width:Math.round((col+1)*area.width/rowSize)-x,height:Math.round((row+1)*area.height/rows)-y};
  });
}
module.exports={paths,ids,names,normalizePrefs,fit,tileRects};
