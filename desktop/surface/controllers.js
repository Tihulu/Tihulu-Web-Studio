// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(()=>{
  const modes=['play','helper','knobs'];
  // Keep the named controls unique. Exclude bank selection, RPN/NRPN,
  // data-entry and channel-mode commands from freely assignable controls.
  const reserved=new Set([1,4,6,11,32,38,64,74,96,97,98,99,100,101]);
  const targets=['mod','expression','filter','wah'];
  for(let n=1;n<120;n++)if(!reserved.has(n))targets.push('cc:'+n);
  Object.freeze(targets);
  const centers=new Map([
    ['pitch',.5],['expression',1],['filter',1],['cc:7',1],
    ['cc:8',64/127],['cc:10',64/127]
  ]);
  const neutral=target=>centers.get(target)??0;
  const validTarget=target=>targets.includes(target);
  const slot=(kind,target,spring=false)=>({kind,target,value:neutral(target),spring});
  const pitch=()=>slot('pitch','pitch',true), pedal=()=>slot('sustain','sustain');
  const slider=target=>slot('slider',target), knob=target=>slot('knob',target);
  const defaults=()=>({
    play:[slot('keys',null),pitch(),slider('expression'),pedal()],
    helper:[pitch(),slider('mod'),slider('expression'),slider('filter'),pedal()],
    knobs:[pitch(),knob('mod'),knob('expression'),knob('filter'),knob('wah'),pedal()]
  });

  // The slot owns its MIDI value, independent of the fingers resting on it.
  // This lets the last finger lift back to an earlier one, then to another
  // controller (e.g. the trackpad), without leaving a stale bend or pedal.
  class StripControls {
    static targets=targets;
    static neutral=neutral;
    static validTarget=validTarget;
    constructor({onValue=()=>{},onChange=()=>{},now=()=>performance.now(),
      later=(fn,ms)=>setTimeout(fn,ms),cancel=id=>clearTimeout(id)}={}){
      this.onValue=onValue;
      this.onChange=onChange;
      this.now=now;
      this.later=later;
      this.cancel=cancel;
      this.banks=defaults();
      this.mode='play';
      this.fingers=new Map();
      this.active=new Set();
      this.returns=new Map();
    }
    get slots(){return this.banks[this.mode];}
    config(){
      const banks={};
      for(const mode of modes)banks[mode]=this.banks[mode].map(({target,spring})=>({target,spring}));
      return {mode:this.mode,banks};
    }
    load(config){
      if(!modes.includes(config?.mode))return false;
      const banks=defaults();
      for(const mode of modes){
        const list=config.banks?.[mode],seen=new Set();
        if(!Array.isArray(list)||list.length!==banks[mode].length)return false;
        for(const [index,s] of banks[mode].entries()){
          const row=list[index];
          if(typeof row?.spring!=='boolean'||seen.has(row.target))return false;
          if((mode==='helper'||mode==='knobs')&&index>0&&index<list.length-1){
            if(!validTarget(row.target))return false;
            s.target=row.target;
          }else if(row.target!==s.target)return false;
          seen.add(s.target);
          s.spring=s.kind!=='keys'&&row.spring;
          s.value=neutral(s.target);
        }
      }
      this._releaseAll();
      this.banks=banks;
      this.mode=config.mode;
      this.onChange();
      return true;
    }
    switchMode(mode){
      if(!modes.includes(mode))return false;
      if(this.mode===mode)return true;
      this._releaseAll();
      this.mode=mode;
      this.onChange();
      return true;
    }
    _control(i){return Number.isInteger(i)&&!!this.slots[i]?.target;}
    _send(i,value){
      const s=this.slots[i];
      if(value===null){
        if(!this.active.delete(i))return;
        s.value=neutral(s.target);
      }else{
        if(this.active.has(i)&&s.value===value)return;
        this.active.add(i);
        s.value=value;
      }
      this.onValue(s.target,value,'strip:'+this.mode+':'+i);
    }
    _stop(i){
      const job=this.returns.get(i);
      if(job){
        this.returns.delete(i);
        this.cancel(job.timer);
      }
    }
    _drop(i){
      this._stop(i);
      for(const [id,f] of this.fingers)if(f.index===i)this.fingers.delete(id);
      this._send(i,null);
    }
    _releaseAll(){
      this.fingers.clear();
      for(const index of this.returns.keys())this._stop(index);
      for(const index of this.active)this._send(index,null);
    }
    clear(){this._releaseAll();this.onChange();}
    reset(index){
      if(!this._control(index))return false;
      this._drop(index);
      this.onChange();
      return true;
    }
    setTarget(index,target){
      if(this.mode==='play'||!this._control(index)||!validTarget(target))return false;
      const s=this.slots[index];
      if(s.kind!=='slider'&&s.kind!=='knob')return false;
      if(s.target===target)return true;
      const other=this.slots.findIndex(item=>item.target===target);
      this._drop(index);
      if(other!==-1){
        this._drop(other);
        this.slots[other].target=s.target;
        this.slots[other].value=neutral(s.target);
      }
      s.target=target;
      s.value=neutral(target);
      this.onChange();
      return true;
    }
    setSpring(index,spring){
      if(!this._control(index)||typeof spring!=='boolean')return false;
      const s=this.slots[index];
      if(s.spring===spring)return true;
      this._stop(index);
      s.spring=spring;
      if(s.kind==='sustain')this._drop(index);
      else if(spring&&this.active.has(index)&&!this._last(index))this._spring(index);
      this.onChange();
      return true;
    }
    _last(index){
      let last;
      for(const f of this.fingers.values())if(f.index===index)last=f;
      return last;
    }
    touch(index,owner,unit){
      if(!this._control(index)||!(Number.isSafeInteger(owner)||typeof owner==='string'&&owner.length>0))return false;
      const s=this.slots[index];
      if(s.kind!=='sustain'&&!Number.isFinite(unit))return false;
      const held=this.fingers.get(owner);
      if(held&&held.index!==index)this.end(owner,true);
      this._stop(index);
      const first=!this._last(index);
      const finger={index,value:s.kind==='sustain'?1:Math.min(1,Math.max(0,unit))};
      this.fingers.set(owner,finger);
      if(s.kind==='sustain'){
        // One press per group of overlapping fingers, never one per move.
        if(first){
          if(s.spring||!s.value)this._send(index,1);
          else this._send(index,null);
        }
      }else if(this._last(index)===finger)this._send(index,finger.value);
      this.onChange();
      return true;
    }
    end(owner,cancelled=false){
      const finger=this.fingers.get(owner);
      if(!finger)return false;
      this.fingers.delete(owner);
      const i=finger.index,s=this.slots[i],other=this._last(i);
      if(other){
        if(s.kind!=='sustain')this._send(i,other.value);
      }else if(cancelled||s.kind==='sustain'&&s.spring){
        this._drop(i);
      }else if(s.spring)this._spring(i);
      this.onChange();
      return true;
    }
    _spring(i){
      this._stop(i);
      const s=this.slots[i],from=s.value,to=neutral(s.target);
      if(from===to){this._send(i,null);return;}
      const start=this.now(), job={};
      this.returns.set(i,job);
      const step=()=>{
        if(this.returns.get(i)!==job)return;
        const dt=Math.max(0,this.now()-start);
        if(dt>=90){
          this.returns.delete(i);
          // The exact MIDI pitch centre is 8192. Send it once before
          // handing the control back to any other still-held surface.
          this._send(i,to);
          this._send(i,null);
        }else{
          job.timer=this.later(step,Math.min(10,Math.ceil(90-dt)));
          this._send(i,to+(from-to)*(1-dt/90)**2);
        }
        this.onChange();
      };
      job.timer=this.later(step,10);
    }
  }
  if(typeof window!=='undefined')window.StripControls=StripControls;
  if(typeof module!=='undefined')module.exports={StripControls};
})();
