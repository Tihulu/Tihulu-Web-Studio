// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(() => {
  const scales = {
    major:[0,2,4,5,7,9,11], minor:[0,2,3,5,7,8,10],
    pentatonic:[0,2,4,7,9], chromatic:[0,1,2,3,4,5,6,7,8,9,10,11]
  };
  const pads = [49,51,54,56,48,47,45,43,37,39,42,46,36,38,44,41];
  const neutral = {pitch:.5, mod:0, expression:1, sustain:0, wah:0, filter:1};
  const cc = {mod:1, expression:11, sustain:64, wah:4, filter:74};
  const clip = (n,max=1) => Math.min(max,Math.max(0,Number.isFinite(n)?n:0));
  const hz = pitch => 440 * Math.pow(2,(pitch-69)/12);
  const bound = (n,min,max,fallback) => Number.isFinite(n) ? Math.max(min,Math.min(max,n)) : fallback;
  const surfaces = ['trackpad','mouse'];
  const hapticSources = [...surfaces,'bar','midi'];
  const same = (a,b) => JSON.stringify(a)===JSON.stringify(b);
  // Convert semitones to a 14-bit wire value once, after combining the
  // tuned note, the helper displacement and the individual vibrato.
  const bendValue = (delta,range) => clip(Math.round(8192+8192*delta/range),16383);
  const now = () => performance.now();
  const neutralInput = {bend:0,sustain:false,volume:1,expression:1,mod:0,filter:1,wah:0};
  const inputCC = {1:'mod',4:'wah',7:'volume',11:'expression',74:'filter'};
  function stepsFor(steps,scale) {
    // A user can flatten the tonic below zero or tune a non-periodic
    // instrument past the first octave. Keep those Touch Bar keys in order.
    const degrees=Array.isArray(steps) ? steps.filter(n=>Number.isFinite(n) && Math.abs(n)<=127) : [];
    return degrees.length ? degrees : Object.hasOwn(scales,scale) ? scales[scale] : scales.major;
  }
  function profile(s,source) {
    const p=s.profiles?.[source] || {};
    const root=bound(p.root,0,127,bound(s.root,0,127,60));
    const low=bound(p.low,0,127,root),high=bound(p.high,low,127,Math.max(low,Math.min(127,root+12)));
    const steps=stepsFor(p.steps ?? s.steps,p.scale ?? s.scale);
    const pitches=[];
    if(Array.isArray(p.pitches)) {
      // Do not round the source pitches, even when two frets share a MIDI anchor.
      for(const n of p.pitches)if(Number.isFinite(n)&&n>=0&&n<=127)pitches.push(n);
    } else {
      for(let octave=Math.floor((low-root)/12);root+12*octave<=high;octave++) {
        for(const offset of steps) {
          const pitch=root+12*octave+offset;
          if(pitch>=low && pitch<=high)pitches.push(pitch);
        }
      }
    }
    const areaMin=bound(p.areaMin,0,99,0);
    const drumNotes=Array.isArray(p.drumNotes) && [9,16,25].includes(p.drumNotes.length) &&
      Array.from(p.drumNotes).every(n=>Number.isInteger(n) && n>=0 && n<=127) ? p.drumNotes.slice() : pads;
    return {
      role:p.role??s[source],pitches,low,high,drumNotes,
      velocity:p.velocity??((p.role??s[source])==='drums'?'fixed':'y'),fixedVelocity:Math.round(bound(p.fixedVelocity,1,127,96)),
      areaMin,areaMax:bound(p.areaMax,areaMin+.001,100,Math.max(1,areaMin+1)),
      areaTarget:p.areaTarget??'off',threshold:bound(p.threshold,0,1,.55),
      vibrato:p.vibrato===true,depth:bound(p.depth,0,200,50),rate:bound(p.rate,1,15,5.6),
      xTarget:p.xTarget??'pitch',yTarget:p.yTarget??'mod'
    };
  }
  function positionPitch(p,x) {
    if(p.role==='fretless')return p.low+x*(p.high-p.low);
    const a=p.pitches;
    if(!a.length)return null;
    if(p.role!=='glide')return a[Math.min(a.length-1,Math.floor(x*a.length))];
    const position=clip(x*a.length-.5,a.length-1), index=Math.floor(position);
    return a[index]+(position-index)*((a[index+1]??a[index])-a[index]);
  }
  function areaFor(p,point) {
    return Number.isFinite(point.size) && point.size>=0 ?
      clip((point.size-p.areaMin)/(p.areaMax-p.areaMin)) : null;
  }
  function attackVelocity(p,y,area) {
    if(p.velocity==='area')return area===null?p.fixedVelocity:Math.max(1,Math.round(127*area));
    if(p.velocity==='fixed')return p.fixedVelocity;
    return Math.round(65+55*(1-y));
  }
  const defaults = {
    trackpad:'keys', mouse:'off', lid:'off', low:70, high:120, invert:false,
    root:60, scale:'major', channel:1, output:'tihulu-virtual-source', input:'', outputBendRange:2,
    route:'audio', haptic:false, gain:.35, volume:.5, voice:'grand-piano', musicalHaptics:true,
    hapticSources:Object.fromEntries(hapticSources.map(id=>[id,true]))
  };

  class SurfacePlayer {
    constructor(send, bank=globalThis.MacVoices) {
      this.send = send;
      this.bank = bank;
      this.tails = new Set();
      this.settings = {...defaults};
      this.voices = new Map();
      this.owners = new Map();
      this.controls = {...neutral};
      this.incoming = new Map();
      this.members = new Set();
      this.drums = new Set();
      this.drumAreas = new Map();
      this.drumLevel = 127;
      this.profiles = Object.fromEntries(surfaces.map(source=>[source,profile(this.settings,source)]));
      this.fingers = new Map();
      this.helperLead = new Map();
      this.manualPedal = false;
      this.barSteps = scales.major;
    }
    layout(source) { return this.profiles[source]?.pitches.slice() ?? []; }
    configure(next) {
      const prev = this.settings, s = {...prev,...next};
      // The panel edits one shared settings object. Keep a snapshot so
      // enabling or muting a single source can update its held tones.
      s.hapticSources={...prev.hapticSources};
      for(const id of hapticSources)if(typeof next?.hapticSources?.[id]==='boolean')
        s.hapticSources[id]=next.hapticSources[id];
      if (s.outputBendRange!==12) s.outputBendRange=2;
      const changed = names => names.some(k=>prev[k]!==s[k]);
      if (changed(['channel','input','output','route']) ||
          (prev.route!=='audio' && changed(['outputBendRange']))) {
        if (this.voices.size || this.owners.size || this.incoming.size || this.drumAreas.size || this.tails.size) this.panic();
      }
      if(changed(['lid','low','high','invert']))this.release('lid');
      for(const source of surfaces) {
        const replacement=profile(s,source);
        if(!same(this.profiles[source],replacement))this.release(source,true);
        this.profiles[source]=replacement;
      }
      const barSteps=stepsFor(s.steps,s.scale);
      if(prev.root!==s.root || !same(this.barSteps,barSteps))this.release('bar',true);
      this.barSteps=barSteps;
      this.settings = s;
      if (changed(['voice','route'])) this.warm();
      if (changed(['gain'])) this.send({type:'hapticGain',value:clip(s.gain)});
      if (changed(['volume']) && this.master) this.master.gain.setTargetAtTime(clip(s.volume),this.ctx.currentTime,.01);
      const motorChanged=changed(['haptic','musicalHaptics']);
      if (motorChanged || hapticSources.some(id=>s.hapticSources[id]!==prev.hapticSources[id])) {
        for (const v of this.voices.values()) {
          if(!motorChanged && s.hapticSources[v.source]===prev.hapticSources[v.source])continue;
          this.unfeel(v);
          if (!v.drum && s.haptic) this.feel(v);
        }
        this.timer();
      }
    }
    warm() {
      if (!this.ctx?.decodeAudioData || this.settings.route==='midi') return;
      // Do not block MIDI or interrupt held notes while the next timbre decodes.
      this.bank?.warmInstrument?.(this.ctx,this.settings.voice)?.catch(()=>{});
      this.bank?.prepareDrumRoom?.(this.ctx)?.catch(()=>{});
    }
    async unlock() {
      if (typeof AudioContext === 'undefined') return;
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = this.ctx = new AudioContext({latencyHint:'interactive'});
        // Vibrato comes from each finger's pitch below. Leave shared LFO
        // depth silent and keep the waveform/noise cache per audio context.
        this.createVoice=this.bank?.createHandVoiceFactory(ctx,ctx.createGain());
        this.master = ctx.createGain();
        this.master.gain.value = clip(this.settings.volume);
        this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
        this.warm();
      }
      if (this.ctx.state !== 'running') await this.ctx.resume();
    }
    startSound(v) {
      if (!this.ctx || this.settings.route === 'midi') return;
      const ctx=this.ctx, now=ctx.currentTime;
      if (v.drum && this.drums.size>=24) {
        const oldest=this.drums.values().next().value;
        oldest.osc.stop(now);
        this.drums.delete(oldest);
      }
      v.amp=ctx.createGain();
      v.amp.gain.value=0;
      v.amp.connect(this.master);
      v.filter=ctx.createBiquadFilter();
      v.filter.connect(v.amp);
      const tone=this.settings.voice;
      if (!v.drum && this.createVoice && !['sine','triangle','sawtooth'].includes(tone) && this.bank.isHandTone(tone)) {
        const pitch=this.pitch(v);
        const voice=v.instrument=this.createVoice(tone,pitch,0,v.velocity);
        const [attack,decay,sustain]=voice.model.adsr;
        // Keep the envelope separate from the live expression and wah path.
        // A slide or pressure change must never attack a sustained note again.
        v.osc=voice.osc;
        // A pluck can finish naturally long before a held finger or MIDI
        // sustain pedal lifts. Keep ownership and the eventual note-off,
        // but retire the audio nodes now. Release replaces this handler
        // with finishTail when the key is lifted before playback ends.
        if (voice.recorded) v.osc.onended=()=>{
          v.osc.onended=null;
          voice.detach();
          v.filter.disconnect();v.amp.disconnect();
          v.osc=v.instrument=v.filter=v.amp=null;
          if(this.interval)this.timer();
        };
        voice.strike(now,attack,v.velocity,hz(pitch));
        voice.amp.gain.setTargetAtTime(1,now,Math.max(.0001,attack/3));
        voice.amp.gain.setTargetAtTime(sustain,now+attack,Math.max(.0001,decay/3));
        voice.begin(now,v.filter);
        return;
      }
      const take=v.drum && this.bank?.drumTake?.(ctx,v.note,v.velocity/127);
      if (take) {
        if (v.note===42 || v.note===44) {
          for (const other of this.drums) if (other.note===46) {
            other.amp.gain.cancelScheduledValues(now);
            other.amp.gain.setTargetAtTime(0,now,.005);
            other.osc.stop(now+.035);
          }
        }
        v.osc=take.source;
        v.filter.type='allpass';
        v.amp.gain.setValueAtTime(.32*take.gain*this.level(v),now);
      } else if (!v.drum || v.note===36 || [41,43,45,47,48].includes(v.note)) {
        const osc = v.osc = ctx.createOscillator();
        osc.type = v.drum?'sine':(['sine','triangle','sawtooth'].includes(this.settings.voice)?this.settings.voice:'triangle');
        if (!v.drum) {
          osc.frequency.value = hz(this.pitch(v));
        } else {
          osc.frequency.setValueAtTime(hz(v.note)*2,now);
          osc.frequency.exponentialRampToValueAtTime(hz(v.note)*.75,now+.085);
        }
      } else {
        if (!this.noise) {
          this.noise=ctx.createBuffer(1,Math.ceil(.7*ctx.sampleRate),ctx.sampleRate);
          const data=this.noise.getChannelData(0);
          for (let i=0;i<data.length;i++) data[i]=Math.random()*2-1;
        }
        v.osc=ctx.createBufferSource();
        v.osc.buffer=this.noise;
        v.filter.type='highpass';
        v.filter.frequency.value = [42,44,46,49,51].includes(v.note)?5600:750;
      }
      v.osc.connect(v.filter);
      v.osc.onended=()=>{
        this.drums.delete(v);
        v.osc.disconnect(); v.filter.disconnect(); v.amp.disconnect();
      };
      v.osc.start(now);
      if (v.drum) {
        this.drums.add(v);
        if(take)return; // A recorded hit ends on its own, including its room tail.
        const end=now+([42,44,37].includes(v.note) ? .075 : [49,51,46].includes(v.note) ? .6 : .26);
        v.amp.gain.setValueAtTime(.46*v.velocity/127*this.level(v),now);
        v.amp.gain.exponentialRampToValueAtTime(.0001,end);
        v.osc.stop(end);
      }
    }
    finishTail(v,immediate=false) {
      if (!this.tails.delete(v)) return;
      v.osc.onended=null;
      if(immediate)v.instrument.stop(this.ctx.currentTime);
      v.instrument.detach();
      v.filter.disconnect();v.amp.disconnect();
    }
    releaseInstrument(v,force) {
      const now=this.ctx.currentTime, gain=v.instrument.amp.gain;
      const duration=force ? .025 : Math.max(.025,v.instrument.model.adsr[3]);
      this.tails.add(v);
      if(this.ctx.state!=='running')return this.finishTail(v,true);
      if(gain.cancelAndHoldAtTime)gain.cancelAndHoldAtTime(now);
      else {
        const level=gain.value;
        gain.cancelScheduledValues(now);
        gain.setValueAtTime(level,now);
      }
      gain.setTargetAtTime(0,now,duration/7);
      v.osc.onended=()=>this.finishTail(v);
      v.instrument.stop(now+duration);
      if(this.tails.size>32)this.finishTail(this.tails.values().next().value,true);
    }
    input(v) {
      return v.source==='midi' ? this.incoming.get(v.ch) ?? neutralInput : neutralInput;
    }
    level(v) {
      const input=this.input(v);
      return clip(v.expression*this.controls.expression*input.expression*input.volume);
    }
    pitch(v) {
      return clip(v.pitch + (this.controls.pitch-.5)*4 + this.input(v).bend + v.wave + v.modWave,127);
    }
    feel(v,attack=false) {
      const s=this.settings;
      if (!s.haptic || s.hapticSources[v.source]===false || (v.drum && !attack)) return;
      if (!s.musicalHaptics) {
        if (attack && s.gain>0) this.send({type:'haptic',pattern:'generic'});
        return;
      }
      const note=v.drum?v.note:this.pitch(v),gain=this.level(v);
      if(!attack && v.feeling && note===v.lastNote && gain===v.lastGain)return;
      this.send({type:'hapticTone',owner:v.key,notes:[note],
        velocity:v.velocity,gain,kind:v.drum?'drum':'note'});
      v.lastNote=note;v.lastGain=gain;
      v.feeling=!v.drum;
    }
    unfeel(v) {
      if (v.feeling) this.send({type:'hapticTone',owner:v.key,notes:[]});
      v.feeling=false;
    }
    refresh(v,attack=false) {
      if (!v.drum && v.osc) {
        const now=this.ctx.currentTime, c=this.controls, input=this.input(v);
        const frequency=hz(this.pitch(v));
        if(v.instrument) {
          for(const {osc,ratio} of v.instrument.oscillators)
            osc.frequency.setTargetAtTime(frequency*ratio,now,.005);
        } else v.osc.frequency.setTargetAtTime(frequency,now,.005);
        const cutoff=c.filter*input.filter*(1-.85*Math.max(c.wah,input.wah));
        v.filter.frequency.setTargetAtTime(160+14000*cutoff,now,.012);
        v.amp.gain.setTargetAtTime(.18*this.level(v)*v.velocity/127,now,.005);
      }
      this.feel(v,attack);
    }
    // CC1 is already delivered to the synth. Only the independent finger's
    // vibrato goes into pitch bend, so a DAW never applies modulation twice.
    modDepth(v) {return Math.max(this.input(v).mod,this.controls.mod)*.65;}
    vibrates(v) {
      return !v.drum && ((v.depth && (v.member || v.osc || v.feeling)) ||
        (this.modDepth(v)>0 && (v.osc || v.feeling)));
    }
    timer() {
      for(const v of this.voices.values()) if(this.vibrates(v)) {
        if(!this.interval) {
          this.interval=setInterval(()=>this.tick(now()),12);
          this.interval.unref?.();
        }
        return;
      }
      clearInterval(this.interval);this.interval=null;
    }
    tick(timestamp) {
      for(const v of this.voices.values()) if(this.vibrates(v)) {
        const phase=2*Math.PI*(timestamp-v.began)/1000;
        v.wave=(v.depth/100)*Math.sin(v.rate*phase);
        v.modWave=this.modDepth(v)*Math.sin(5.6*phase);
        if(v.member && v.depth)this.retune(v);
        this.refresh(v);
      }
    }
    wire(...bytes) {
      const {route,output} = this.settings;
      if (route!=='audio' && output) this.send({type:'midi',port:output,bytes});
    }
    bend(ch,delta) {
      const val=bendValue(delta,this.settings.outputBendRange);
      this.wire(224+ch,val&127,val>>7);
    }
    memberCC(v,kind,unit) {
      const value=Math.round(127*clip(unit));
      if(v.cc[kind]!==value) {
        this.wire(176+v.ch,cc[kind],value);
        v.cc[kind]=value;
      }
    }
    updateCC(v) {
      for(const kind of Object.keys(cc))
        this.memberCC(v,kind,kind==='expression'?this.level(v):this.controls[kind]);
    }
    retune(v,attack=false) {
      const range=this.settings.outputBendRange;
      const target=v.pitch+(this.controls.pitch-.5)*4;
      const base=clip(target,127);
      if(attack && v.glide && range===12) {
        // A tuned octave such as 60.17…72.17 exceeds a bend from key 60.
        // Choose the adjacent key at the edge when it covers both ends.
        const p=this.profiles[v.source];
        if(p) {
          const low=p.role==='glide'?Math.min(...p.pitches):p.low;
          const high=p.role==='glide'?Math.max(...p.pitches):p.high;
          const first=Math.ceil(high-range),last=Math.floor(low+range);
          if(high-low<=range+1e-9)v.note=bound(v.note,first,last,v.note);
        }
      }
      const reanchor=Math.abs(base-v.note)+v.depth/100>range && Math.round(base)!==v.note;
      if(reanchor && !attack && v.down) {
        this.wire(128+v.ch,v.note,0);
        this.memberCC(v,'sustain',0);
      }
      if(reanchor && (attack || v.down))v.note=Math.round(base);
      const bend=bendValue(clip(target+v.wave,127)-v.note,range);
      if(bend!==v.bend) {
        this.wire(224+v.ch,bend&127,bend>>7);
        v.bend=bend;
      }
      if(attack || (reanchor && v.down)) {
        this.updateCC(v);
        this.wire(144+v.ch,v.note,v.velocity);
      }
    }
    note(key,source,pitch,velocity,drum=false,glide=false,inputChannel,attrs={}) {
      const s=this.settings, midi=source==='midi', old=this.voices.get(key);
      if (!Number.isFinite(pitch) || pitch<0 || pitch>127) {this.off(key,true);return;}
      const {depth=0,rate=5.6,area=null,expression=1,isolated=false,padIndex}=attrs;
      if (old?.down && !midi && (glide || old.pitch===pitch && old.padIndex===padIndex)) {
        if(old.pitch===pitch && old.depth===depth && old.area===area && old.expression===expression)return;
        const depthChanged=old.depth!==depth;
        Object.assign(old,{pitch,depth,area,expression});
        if(!depth)old.wave=0;
        if(old.member) {
          this.retune(old);
          this.memberCC(old,'expression',this.level(old));
        }
        if(depthChanged)this.timer();
        this.refresh(old);
        return;
      }
      if (old) this.off(key,true);
      if (this.voices.size>=64) return;
      const wired=!midi && s.route!=='audio' && !!s.output;
      const member=wired && !drum && (isolated || glide || !Number.isInteger(pitch));
      let ch=midi?inputChannel:drum?9:s.channel-1;
      if (member) {
        // Never share a bend channel between fingers, the helper base channel or GM percussion.
        ch=Array.from({length:16},(_,i)=>(i+s.channel)%16)
          .find(n=>n!==9 && n!==s.channel-1 && !this.members.has(n));
        if (ch===undefined) return;
        this.members.add(ch);
      }
      const v={key,source,ch,note:Math.round(pitch),pitch,velocity,drum,glide,wired,member,down:true,
        wave:0,modWave:0,began:now(),depth,rate,area,expression,padIndex};
      if (member) {
        v.cc=Object.fromEntries(Object.keys(cc).map(kind=>[kind,neutral[kind]*127]));
        this.retune(v,true);
      } else if (wired && !this.otherHeld(v))this.wire(144+ch,v.note,velocity);
      this.voices.set(key,v);
      this.startSound(v);
      this.refresh(v,true);
      if(this.vibrates(v))this.timer();
    }
    otherHeld(v) {
      for (const other of this.voices.values())
        if (v!==other && other.wired && other.down && other.ch===v.ch && other.note===v.note) return true;
      return false;
    }
    off(key,force=false) {
      const v=this.voices.get(key);
      if (!v) return;
      if (v.wired && v.down && !this.otherHeld(v)) this.wire(128+v.ch,v.note,0);
      v.down=false;
      if (!force && !v.drum && (this.controls.sustain || (v.source==='midi' && this.incoming.get(v.ch)?.sustain))) return;
      if (v.member) {
        // Clear a latched pedal before centring the wheel. Reset every
        // touched controller before this channel can pass to another finger.
        this.memberCC(v,'sustain',0);
        this.bend(v.ch,0);
        for(const kind of Object.keys(cc))this.memberCC(v,kind,neutral[kind]);
        this.members.delete(v.ch);
      }
      if (v.instrument) this.releaseInstrument(v,force);
      else if (v.osc && (!v.drum || force)) {
        const now=this.ctx.currentTime;
        v.amp.gain.cancelScheduledValues(now);
        v.amp.gain.setTargetAtTime(0,now,.008);
        v.osc.stop(now+.06);
      }
      this.unfeel(v);
      this.voices.delete(key);
      if(this.interval)this.timer();
    }
    release(source,force=false) {
      this.fingers.delete(source);
      this.helperLead.delete(source);
      if(source==='lid')this.manualPedal=false;
      for (const v of this.voices.values()) if(v.source===source) this.off(v.key,force);
      if(this.drumAreas.delete(source))this.drumExpression();
      for (const [kind,owners] of this.owners) if(owners.has(source)) this.control(kind,null,source);
    }
    drumExpression() {
      // All GM pads share channel 10. Combine the largest contact from
      // each kit, restoring the other kit's value as soon as one lifts.
      const size=this.drumAreas.size?Math.max(...this.drumAreas.values()):1;
      const active=this.drumAreas.size || this.settings.channel===10;
      const value=active ? Math.round(127*size*this.controls.expression) : 127;
      if(value!==this.drumLevel)this.wire(185,11,value);
      this.drumLevel=value;
    }
    // User-mapped CCs target the selected output channel. They do not
    // duplicate the MIDI In stream or change individual note bends.
    assignCC(kind,unit,source) {
      const Driver=typeof window!=='undefined'?window.StripControls:require('./controllers.js').StripControls;
      if(!Driver.validTarget(kind) || !kind.startsWith('cc:'))return;
      const map=this.owners.get(kind) || new Map();
      const last=Array.from(map.values()).at(-1);
      map.delete(source);
      if(Number.isFinite(unit))map.set(source,clip(unit));
      if(map.size)this.owners.set(kind,map);else this.owners.delete(kind);
      const current=Array.from(map.values()).at(-1) ?? Driver.neutral(kind);
      if(last===undefined && !map.size || Math.round(last*127)===Math.round(current*127))return;
      this.wire(175+this.settings.channel,Number(kind.slice(3)),Math.round(current*127));
    }
    control(kind,unit,source='manual') {
      if(typeof kind==='string' && kind.startsWith('cc:'))return this.assignCC(kind,unit,source);
      if (!Object.hasOwn(neutral,kind)) return;
      const owners=this.owners.get(kind) || new Map();
      if (Number.isFinite(unit) && owners.has(source)) {
        const previous=owners.get(source);
        if(previous===clip(unit))return;
        // A resting finger should not steal a shared axis from the
        // other surface or a Touch Bar slider on every noisy sample.
        // Only a displaced owner waits for 1 cent or one CC step.
        if(surfaces.includes(source) && kind!=='sustain' && previous!==this.controls[kind] &&
           Math.abs(previous-clip(unit))+Number.EPSILON<(kind==='pitch' ? .0025 : 1/127))return;
      }
      owners.delete(source);
      if(Number.isFinite(unit)) owners.set(source,clip(unit));
      if(owners.size) this.owners.set(kind,owners); else this.owners.delete(kind);
      let value=Array.from(owners.values()).at(-1) ?? neutral[kind];
      if(kind==='sustain') value=Number(Array.from(owners.values()).some(u=>u>=.5));
      const last=this.controls[kind];
      if (last===value) return;
      this.controls[kind]=value;
      const ch=this.settings.channel-1;
      if (kind==='pitch') {
        // The helper still moves the instrument by two semitones in each
        // direction. Changing sensitivity affects only the wire encoding.
        const range=this.settings.outputBendRange;
        if(bendValue((value-.5)*4,range)!==bendValue((last-.5)*4,range))this.bend(ch,(value-.5)*4);
      } else if ((kind!=='expression'||ch!==9) && Math.round(value*127)!==Math.round(last*127))
        this.wire(176+ch,cc[kind],Math.round(value*127));
      if(kind==='expression')this.drumExpression();
      for(const v of this.voices.values()) {
        if(v.member) {
          if(kind==='pitch')this.retune(v);
          else this.memberCC(v,kind,kind==='expression'?this.level(v):value);
        }
        if(kind==='mod' && !this.modDepth(v))v.modWave=0;
        if(kind==='sustain' && !value && !v.down)this.off(v.key);
        else if(kind!=='sustain')this.refresh(v);
      }
      if(kind==='mod')this.timer();
    }
    pedal(unit,fromSensor=false) {
      const s=this.settings;
      // The manual slider and the sensor share one owner. On handoff
      // there must be no intermediate pedal-up cancelling held notes.
      this.manualPedal=!fromSensor && Number.isFinite(unit);
      if(fromSensor && s.lid==='sustain') {
        const held=this.owners.get('sustain')?.get('lid')>=.5;
        // Allow a one-degree wobble around the calibrated midpoint.
        const margin=Math.min(.25,1.5/(s.high-s.low));
        unit=Number(unit>=(held ? .5-margin : .5));
      }
      this.control(s.lid,unit,'lid');
    }
    contacts(source,points) {
      if(!surfaces.includes(source) || !Array.isArray(points))return;
      const p=this.profiles[source], role=p.role;
      const valid=points.filter(q=>Number.isFinite(q?.x) && Number.isFinite(q.y) && Number.isInteger(q.id));
      if(!valid.length || role==='off'){this.release(source);return;}
      const helper=role==='helper' || Object.hasOwn(neutral,role);
      const maximum=valid.reduce((max,q)=>Math.max(max,areaFor(p,q)??-1),-1);
      const mapped=new Map();
      if(helper) {
        // Native contact order may change between frames. Follow the
        // original finger until it lifts, independently on each device.
        const id=this.helperLead.get(source);
        const first=valid.find(q=>q.id===id)??valid[0];
        this.helperLead.set(source,first.id);
        if(role==='helper'){
          mapped.set(p.xTarget,clip(first.x));
          mapped.set(p.yTarget,1-clip(first.y));
        }else mapped.set(role,role==='sustain'?1:role==='pitch'?clip(first.x):1-clip(first.y));
      }
      if(p.areaTarget==='sustain') {
        // Small variations near the threshold must not chatter CC64.
        const held=this.owners.get('sustain')?.get(source)>=.5;
        const down=maximum>=Math.max(0,p.threshold-(held ? .04 : 0));
        mapped.set('sustain',Number(down || mapped.get('sustain')>=.5));
      } else if(helper && p.areaTarget==='expression' && maximum>=0)mapped.set('expression',maximum);
      for(const [kind,owners] of this.owners)
        if(owners.has(source) && !mapped.has(kind))this.control(kind,null,source);
      for(const [kind,value] of mapped)this.control(kind,value,source);
      if(helper)return;
      if(role==='drums' && p.areaTarget==='expression') {
        if(maximum>=0)this.drumAreas.set(source,maximum);
        else this.drumAreas.delete(source);
        this.drumExpression();
      }
      const fingers=this.fingers.get(source) || new Map();
      this.fingers.set(source,fingers);
      const active=new Set(valid.map(q=>q.id));
      for(const id of fingers.keys())if(!active.has(id)){
        fingers.delete(id);
        this.off(source+':'+id);
      }
      for(const point of valid) {
        const x=clip(point.x),y=clip(point.y), key=source+':'+point.id;
        if(!fingers.has(point.id))fingers.set(point.id,y);
        const area=areaFor(p,point);
        const velocity=attackVelocity(p,y,area);
        const expression=p.areaTarget==='expression' && area!==null?area:1;
        if(role==='drums') {
          const side=Math.sqrt(p.drumNotes.length);
          const index=side*Math.min(side-1,Math.floor(side*y))+Math.min(side-1,Math.floor(side*x));
          this.note(key,source,p.drumNotes[index],velocity,true,false,undefined,{area,padIndex:index,expression});
        } else if(['keys','fretless','glide'].includes(role)) {
          // Pocket Studio's relative Y dead zone. The starting edge is
          // specific to a finger, independent of contact ordering and X.
          const depth=p.vibrato?p.depth*clip((fingers.get(point.id)-y-.02)/(1/3-.02)):0;
          this.note(key,source,positionPitch(p,x),velocity,false,role!=='keys',undefined,{
            depth,rate:p.rate,area,expression,isolated:p.vibrato || p.areaTarget==='expression'
          });
        }
      }
    }
    midiIn(bytes,port) {
      if(!this.settings.input || port!==this.settings.input || !Array.isArray(bytes) || bytes.length!==3) return;
      const [status,n,v]=bytes, ch=status&15, family=status&240;
      if(!Number.isInteger(status) || status<128 || status>239 || ![n,v].every(x=>Number.isInteger(x) && x>=0 && x<128))return;
      const key='midi:'+ch+':'+n;
      const controls=this.incoming.get(ch)||{...neutralInput};
      this.incoming.set(ch,controls);
      // Incoming notes terminate here. Never echo a DAW or USB input back to MIDI.
      if(family===144 && v)return this.note(key,'midi',n,v,ch===9,false,ch);
      if(family===128 || family===144)return this.off(key);
      if(family===224)controls.bend=((v<<7)+n-8192)/4096;
      else if(family===176) {
        if(n===64)controls.sustain=v>=64;
        else if(n===121)Object.assign(controls,neutralInput);
        else if(Object.hasOwn(inputCC,n)) controls[inputCC[n]]=v/127;
        else if(n!==120 && n!==123)return;
      } else return;
      for(const voice of this.voices.values()) if(voice.source==='midi' && voice.ch===ch) {
        if(family===176 && (n===120 || n===123))this.off(voice.key,true);
        else {
          if(!voice.down && !controls.sustain && !this.controls.sustain) {this.off(voice.key);continue;}
          if(!this.modDepth(voice))voice.modWave=0;
          this.refresh(voice);
        }
      }
      this.timer();
    }
    event(e) {
      const s=this.settings;
      switch(e.type) {
        case 'contacts':this.contacts(e.source,e.contacts);break;
        case 'midiIn':this.midiIn(e.bytes,e.port);break;
        case 'lid':
          if(Number.isFinite(e.degrees) && s.high>s.low) {
            const unit=clip((e.degrees-s.low)/(s.high-s.low));
            this.pedal(s.invert?1-unit:unit,true);
          }
          break;
        case 'devices':
          if(e.lid===false && !this.manualPedal)this.release('lid');
          for(const source of surfaces)if(e[source]===false)this.release(source,true);
          break;
        case 'inputReset':this.panic();break;
      }
    }
    bar(index,down) {
      if(!Number.isInteger(index)||index<0||index>7)return;
      const scale=this.barSteps;
      const key='bar:'+index;
      if(down)this.note(key,'bar',this.settings.root+scale[index%scale.length]+12*Math.floor(index/scale.length),98);
      else this.off(key);
    }
    test() {
      clearTimeout(this.testTimer);
      this.off('test',true);
      this.note('test','test',this.settings.root,94);
      this.testTimer=setTimeout(()=>this.off('test',true),325);
    }
    testHaptic() {
      if(!this.settings.musicalHaptics) { this.send({type:'haptic',pattern:'generic'});return; }
      clearTimeout(this.motorTimer);
      this.send({type:'hapticTone',owner:'preview',notes:[57],velocity:95,gain:1,kind:'note'});
      this.motorTimer=setTimeout(()=>this.send({type:'hapticTone',owner:'preview',notes:[]}),280);
    }
    releaseSurfaces() {
      this.fingers.clear();
      this.helperLead.clear();
      this.manualPedal=false;
      clearTimeout(this.testTimer);clearTimeout(this.motorTimer);
      if (this.motorTimer) {
        this.send({type:'hapticTone',owner:'preview',notes:[]});
        this.motorTimer=null;
      }
      for(const v of this.voices.values())if(v.source!=='midi')this.off(v.key,true);
      this.drumAreas.clear();
      this.drumExpression();
      for(const [kind,owners] of this.owners) {
        if(kind.startsWith('cc:')){
          // Drop competing owners together to avoid sending stale positions.
          const key=Array.from(owners.keys()).at(-1);
          const last=owners.get(key);
          owners.clear();if(key!==undefined)owners.set(key,last);
          this.assignCC(kind,null,key);
        }else{owners.clear();this.control(kind,null);}
      }
    }
    panic() {
      this.releaseSurfaces();
      for(const key of this.voices.keys())this.off(key,true);
      for(const tail of this.tails)this.finishTail(tail,true);
      for(const drum of this.drums) drum.osc.stop(this.ctx.currentTime);
      this.drums.clear();
      this.incoming.clear();
      this.timer();
      this.send({type:'panic'});
    }
  }
  if(typeof window!=='undefined')window.SurfacePlayer=SurfacePlayer;
  if(typeof module!=='undefined')module.exports={SurfacePlayer};
})();
