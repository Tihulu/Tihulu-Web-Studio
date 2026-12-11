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
  const defaults = {
    trackpad:'keys', mouse:'off', lid:'off', low:70, high:120, invert:false,
    root:60, scale:'major', channel:1, output:'tihulu-virtual-source', input:'',
    route:'audio', haptic:false, gain:.35, volume:.5, voice:'triangle', musicalHaptics:true
  };

  class SurfacePlayer {
    constructor(send) {
      this.send = send;
      this.settings = {...defaults};
      this.voices = new Map();
      this.owners = new Map();
      this.controls = {...neutral};
      this.incoming = new Map();
      this.members = new Set();
      this.drums = new Set();
    }
    configure(next) {
      const prev = this.settings, s = {...prev,...next};
      const changed = names => names.some(k=>prev[k]!==s[k]);
      if (changed(['trackpad','mouse','lid','root','scale','channel','input','output','route','invert','low','high'])) {
        if (this.voices.size || this.owners.size || this.incoming.size) this.panic();
      }
      this.settings = s;
      if (changed(['gain'])) this.send({type:'hapticGain',value:clip(s.gain)});
      if (changed(['volume']) && this.master) this.master.gain.setTargetAtTime(clip(s.volume),this.ctx.currentTime,.01);
      if (changed(['haptic','musicalHaptics'])) {
        for (const v of this.voices.values()) {
          this.unfeel(v);
          if (!v.drum && s.haptic) this.feel(v);
        }
      }
    }
    async unlock() {
      if (typeof AudioContext === 'undefined') return;
      if (!this.ctx || this.ctx.state === 'closed') {
        const ctx = this.ctx = new AudioContext({latencyHint:'interactive'});
        this.master = ctx.createGain();
        this.master.gain.value = clip(this.settings.volume);
        this.master.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
        const lfo = ctx.createOscillator();
        this.vibrato = ctx.createGain();
        this.vibrato.gain.value = 0;
        lfo.frequency.value = 5.6;
        lfo.connect(this.vibrato);
        lfo.start();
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
      if (!v.drum || v.note===36 || [41,43,45,47,48].includes(v.note)) {
        const osc = v.osc = ctx.createOscillator();
        osc.type = v.drum?'sine':(['sine','triangle','sawtooth'].includes(this.settings.voice)?this.settings.voice:'triangle');
        if (!v.drum) {
          osc.frequency.value = hz(this.pitch(v));
          this.vibrato.connect(osc.detune);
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
        if (!v.drum) this.vibrato.disconnect(v.osc.detune);
        this.drums.delete(v);
        v.osc.disconnect(); v.filter.disconnect(); v.amp.disconnect();
      };
      v.osc.start(now);
      if (v.drum) {
        this.drums.add(v);
        const end=now+([42,44,37].includes(v.note) ? .075 : [49,51,46].includes(v.note) ? .6 : .26);
        v.amp.gain.setValueAtTime(.46*v.velocity/127*this.controls.expression,now);
        v.amp.gain.exponentialRampToValueAtTime(.0001,end);
        v.osc.stop(end);
      }
    }
    pitch(v) {
      const bend = this.incoming.get(v.ch)?.bend ?? 0;
      return clip(v.pitch + (this.controls.pitch-.5)*4 + (v.source==='midi'?bend:0),127);
    }
    feel(v,attack=false) {
      const s=this.settings;
      if (!s.haptic || (v.drum && !attack)) return;
      if (!s.musicalHaptics) {
        if (attack && s.gain>0) this.send({type:'haptic',pattern:'generic'});
        return;
      }
      this.send({type:'hapticTone',owner:v.key,notes:[v.drum?v.note:this.pitch(v)],
        velocity:v.velocity,gain:this.controls.expression,kind:v.drum?'drum':'note'});
      v.feeling=!v.drum;
    }
    unfeel(v) {
      if (v.feeling) this.send({type:'hapticTone',owner:v.key,notes:[]});
      v.feeling=false;
    }
    refresh(v,attack=false) {
      if (!v.drum && v.osc) {
        const now=this.ctx.currentTime, c=this.controls;
        v.osc.frequency.setTargetAtTime(hz(this.pitch(v)),now,.005);
        v.filter.frequency.setTargetAtTime(160+14000*c.filter*(1-.85*c.wah),now,.012);
        v.amp.gain.setTargetAtTime(.18*c.expression*v.velocity/127,now,.005);
      }
      this.feel(v,attack);
    }
    wire(...bytes) {
      const {route,output} = this.settings;
      if (route!=='audio' && output) this.send({type:'midi',port:output,bytes});
    }
    bend(ch,delta) {
      const val=clip(Math.round(8192+4096*delta),16383);
      this.wire(224+ch,val&127,val>>7);
    }
    note(key,source,pitch,velocity,drum=false,glide=false,inputChannel) {
      const s=this.settings, midi=source==='midi', old=this.voices.get(key);
      if (!Number.isFinite(pitch) || pitch<0 || pitch>127) {this.off(key,true);return;}
      if (old?.down && !midi) {
        if (!glide && old.note===pitch) return;
        if (glide && Math.abs(pitch-old.note)<=1.99) {
          if (Math.abs(old.pitch-pitch)<.002) return;
          old.pitch=pitch;
          if(old.wired)this.bend(old.ch,this.pitch(old)-old.note);
          this.refresh(old); return;
        }
      }
      if (old) this.off(key,true);
      if (this.voices.size>=64) return;
      const wired=!midi && s.route!=='audio' && !!s.output;
      let ch=midi?inputChannel:drum?9:s.channel-1;
      if (glide && wired) {
        // Never share a bend channel between fingers, the helper base channel or GM percussion.
        ch=Array.from({length:16},(_,i)=>(i+s.channel)%16)
          .find(n=>n!==9 && n!==s.channel-1 && !this.members.has(n));
        if (ch===undefined) return;
        this.members.add(ch);
      }
      const v={key,source,ch,note:Math.round(pitch),pitch,velocity,drum,glide,wired,down:true};
      if (wired) {
        if (glide) {
          this.bend(ch,this.pitch(v)-v.note);
          for (const [kind,num] of Object.entries(cc)) if (this.controls[kind]!==neutral[kind])
            this.wire(176+ch,num,Math.round(127*this.controls[kind]));
        }
        if (!this.otherHeld(v)) this.wire(144+ch,v.note,velocity);
      }
      this.voices.set(key,v);
      this.startSound(v);
      this.refresh(v,true);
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
      if (v.glide && v.wired) {
        this.bend(v.ch,0);
        for(const [kind,num] of Object.entries(cc)) if(this.controls[kind]!==neutral[kind])
          this.wire(176+v.ch,num,127*neutral[kind]);
        this.members.delete(v.ch);
      }
      if (v.osc && (!v.drum || force)) {
        const now=this.ctx.currentTime;
        v.amp.gain.cancelScheduledValues(now);
        v.amp.gain.setTargetAtTime(0,now,.008);
        v.osc.stop(now+.06);
      }
      this.unfeel(v);
      this.voices.delete(key);
    }
    release(source) {
      for (const v of this.voices.values()) if(v.source===source) this.off(v.key);
      for (const [kind,owners] of this.owners) if(owners.has(source)) this.control(kind,null,source);
    }
    control(kind,unit,source='manual') {
      if (!Object.hasOwn(neutral,kind)) return;
      const owners=this.owners.get(kind) || new Map();
      owners.delete(source);
      if(Number.isFinite(unit)) owners.set(source,clip(unit));
      if(owners.size) this.owners.set(kind,owners); else this.owners.delete(kind);
      let value=Array.from(owners.values()).at(-1) ?? neutral[kind];
      if(kind==='sustain') value=Number(Array.from(owners.values()).some(u=>u>=.5));
      if (this.controls[kind]===value) return;
      this.controls[kind]=value;
      const ch=this.settings.channel-1;
      if (kind==='pitch') {
        this.bend(ch,(value-.5)*4);
        for(const v of this.voices.values()) if(v.wired && v.glide) this.bend(v.ch,this.pitch(v)-v.note);
      } else {
        for(const c of [ch,...this.members]) this.wire(176+c,cc[kind],Math.round(value*127));
      }
      if(kind==='mod' && this.vibrato)this.vibrato.gain.setTargetAtTime(65*value,this.ctx.currentTime,.01);
      for(const v of this.voices.values()) {
        if(kind==='sustain' && !value && !v.down)this.off(v.key);
        else if(kind!=='sustain' && kind!=='mod')this.refresh(v);
      }
    }
    pedal(unit) {
      this.control(this.settings.lid,unit,'lid');
    }
    contacts(source,points) {
      if(!['trackpad','mouse'].includes(source) || !Array.isArray(points))return;
      const role=this.settings[source];
      const valid=points.filter(p=>Number.isFinite(p?.x) && Number.isFinite(p.y) && Number.isInteger(p.id));
      if(!valid.length || role==='off'){this.release(source);return;}
      if(Object.hasOwn(neutral,role)) {
        this.control(role,role==='sustain'?1:role==='pitch'?valid[0].x:1-valid[0].y,source);
        return;
      }
      const active=new Set(valid.map(p=>source+':'+p.id));
      for(const v of this.voices.values()) if(v.source===source && v.down && !active.has(v.key))this.off(v.key);
      for(const p of valid) {
        const x=clip(p.x),y=clip(p.y), key=source+':'+p.id;
        const vel=Math.round(65+55*(1-y));
        if(role==='keys') {
          const scale=scales[this.settings.scale]||scales.major;
          const i=Math.min(scale.length,Math.floor(x*(scale.length+1)));
          this.note(key,source,this.settings.root+(scale[i]??12),vel);
        } else if(role==='fretless')this.note(key,source,this.settings.root+x*12,vel,false,true);
        else if(role==='drums')this.note(key,source,pads[4*Math.min(3,Math.floor(4*y))+Math.min(3,Math.floor(4*x))],96,true);
      }
    }
    midiIn(bytes,port) {
      if(!this.settings.input || port!==this.settings.input || !Array.isArray(bytes) || bytes.length!==3) return;
      const [status,n,v]=bytes, ch=status&15, family=status&240;
      if(!Number.isInteger(status) || ![n,v].every(x=>Number.isInteger(x) && x>=0 && x<128))return;
      const key='midi:'+ch+':'+n;
      const controls=this.incoming.get(ch)||{bend:0,sustain:false};
      this.incoming.set(ch,controls);
      // Incoming notes terminate here. Never echo a DAW or USB input back to MIDI.
      if(family===144 && v)this.note(key,'midi',n,v,ch===9,false,ch);
      else if(family===128 || family===144)this.off(key);
      else if(family===224) {
        controls.bend=((v<<7)+n-8192)/4096;
        for(const voice of this.voices.values()) if(voice.source==='midi' && voice.ch===ch)this.refresh(voice);
      } else if(family===176) {
        if(n===64)controls.sustain=v>=64;
        if(n===121) {controls.sustain=false;controls.bend=0;}
        for(const voice of this.voices.values()) if(voice.source==='midi' && voice.ch===ch) {
          if(n===120 || n===123)this.off(voice.key,true);
          else if(!voice.down)this.off(voice.key);
          else if(n===121)this.refresh(voice);
        }
      }
    }
    event(e) {
      const s=this.settings;
      switch(e.type) {
        case 'contacts':this.contacts(e.source,e.contacts);break;
        case 'midiIn':this.midiIn(e.bytes,e.port);break;
        case 'lid':
          if(Number.isFinite(e.degrees) && s.high>s.low) {
            const unit=clip((e.degrees-s.low)/(s.high-s.low));
            this.pedal(s.invert?1-unit:unit);
          }
          break;
        case 'devices':if(e.lid===false)this.release('lid');break;
        case 'inputReset':this.panic();break;
      }
    }
    bar(index,down) {
      if(!Number.isInteger(index)||index<0||index>7)return;
      const scale=scales[this.settings.scale]||scales.major;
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
      clearTimeout(this.testTimer);clearTimeout(this.motorTimer);
      if (this.motorTimer) {
        this.send({type:'hapticTone',owner:'preview',notes:[]});
        this.motorTimer=null;
      }
      for(const v of this.voices.values())if(v.source!=='midi')this.off(v.key,true);
      for(const [kind,owners] of this.owners) {
        owners.clear(); this.control(kind,null);
      }
    }
    panic() {
      this.releaseSurfaces();
      for(const key of this.voices.keys())this.off(key,true);
      for(const drum of this.drums) drum.osc.stop(this.ctx.currentTime);
      this.drums.clear();
      this.incoming.clear();
      this.send({type:'panic'});
    }
  }
  if(typeof window!=='undefined')window.SurfacePlayer=SurfacePlayer;
  if(typeof module!=='undefined')module.exports={SurfacePlayer};
})();
