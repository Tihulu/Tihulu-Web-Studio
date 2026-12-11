// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
const kits={
  3:[48,45,43,37,39,46,36,38,42],
  4:[49,51,54,56,48,47,45,43,37,39,42,46,36,38,44,41],
  5:[52,55,57,59,53,49,51,54,56,58,48,47,45,43,50,37,39,42,46,40,36,38,44,41,35]
};
function tune(p,preset) {
  const edits=p.tuning[p.scale]||{};
  const steps=preset.steps.map((n,i)=>n+clamp(Number(edits[i])||0,-50,50)/100);
  const low=p.lower??clamp(p.root+steps[0],0,127);
  const high=p.upper??clamp(p.root+(preset.octavePeriodic?steps[0]+12:Math.max(12,...steps)),0,127);
  const pitches=[];
  for(const step of steps){
    const start=preset.octavePeriodic?Math.ceil((low-p.root-step-1e-8)/12):0;
    const last=preset.octavePeriodic?Math.floor((high-p.root-step+1e-8)/12):0;
    for(let k=start;k<=last;k++){
      const n=p.root+12*k+step;
      if(n>=0&&n<=127&&n>=low-1e-8&&n<=high+1e-8)pitches.push(n);
    }
  }
  return {...p,low,high,steps,pitches:[...new Set(pitches)].sort((a,b)=>a-b),
    drumNotes:p.kits[p.grid]||kits[p.grid]};
}
function stripPoint(e) {
  if(!e.down || e.cancelled)return null;
  if(e.index===0)return {key:Math.min(7,Math.floor(clamp(e.value,0,1)*8)),x:e.value,y:e.y};
  if(e.index===1)return {expression:clamp(e.value,0,1)};
  if(e.index===2)return {hold:true};
  return null;
}
const api={tune,stripPoint,kits,clamp};
if(typeof module!=='undefined')module.exports=api;
else window.TouchNotes=api;
})();
