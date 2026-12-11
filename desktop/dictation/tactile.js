// SPDX-License-Identifier: AGPL-3.0-or-later
'use strict';
(() => {
  const messages = {
    play:'Feel text|Metni hisset|Text fühlen',
    stop:'Stop speech|Konuşmayı durdur|Sprache stoppen',
    idle:'Type text, then rest a finger lightly on the trackpad.|Metni yaz, ardından parmağını trackpad’e hafifçe koy.|Text eingeben und einen Finger locker auf das Trackpad legen.',
    arm:'Start hardware to feel speech. No microphone is required.|Konuşmayı hissetmek için donanımı başlat. Mikrofon gerekmez.|Hardware starten, um Sprache zu spüren. Kein Mikrofon nötig.',
    motor:'Speech requires pitched Force Touch vibration.|Konuşma için frekans ayarlı Force Touch titreşimi gerekiyor.|Für Sprache ist frequenzgesteuerte Force-Touch-Vibration erforderlich.',
    gain:'Raise vibration strength under MIDI & haptics.|MIDI ve titreşim bölümünde titreşim şiddetini artır.|Vibrationsstärke unter MIDI & Haptik erhöhen.',
    rendering:'Preparing speech on this Mac…|Konuşma bu Mac’te hazırlanıyor…|Sprache wird auf diesem Mac vorbereitet…',
    playing:'Speaking through the trackpad…|Trackpad konuşuyor…|Das Trackpad spricht…',
    done:'Finished|Tamamlandı|Fertig',
    cancelled:'Stopped|Durduruldu|Gestoppt',
    voice:'Install a macOS voice for the selected language.|Seçtiğin dil için bir macOS sesi yükle.|Eine macOS-Stimme für diese Sprache installieren.',
    length:'Use a shorter phrase, up to 1,000 characters and 90 seconds.|En fazla 1.000 karakter ve 90 saniyelik kısa bir metin kullan.|Kürzeren Text mit bis zu 1.000 Zeichen und 90 Sekunden verwenden.',
    empty:'Type a phrase to feel it.|Hissetmek için bir cümle yaz.|Text zum Fühlen eingeben.',
    timeout:'Speech took too long. Try a shorter phrase.|Konuşma hazırlığı çok uzun sürdü. Daha kısa bir metin dene.|Die Synthese dauert zu lange. Kürzeren Text versuchen.',
    failed:'Speech unavailable. Check the selected macOS voice.|Konuşma hazırlanamadı. Seçtiğin macOS sesini kontrol et.|Sprache nicht verfügbar. Die gewählte macOS-Stimme prüfen.'
  };

  function createTactile({send, state, onStart=()=>{}}) {
    const $=id=>document.getElementById(id);
    const button=$('speakTouch'), rate=$('touchRate'), progress=$('touchProgress');
    const input=$('transcript'), language=$('spoken'), status=$('touchStatus');
    const text=k=>(messages[k]||messages.failed).split('|')[['en','tr','de'].indexOf(document.documentElement.lang)] ||
                  (messages[k]||messages.failed).split('|')[0];
    const base={type:'hapticTone',kind:'speech',owner:'tactile:speech'};
    let task=null, phase='idle';
    function impediment(){
      const {armed,dev,gain}=state();
      if (!armed) return 'arm';
      if (!dev.musicalHaptics) return 'motor';
      if (!(gain>0)) return 'gain';
      return '';
    }
    function stop(reason='cancelled') {
      const old=task;
      if (!old)return;
      task=null;
      clearTimeout(old.timer);
      if (old.preparing)window.dictation.cancelTactile();
      if (old.sounding)send({...base,notes:[]});
      phase=reason;
      progress.value=reason==='done'?1:0;
      update();
    }
    function update() {
      const blocked=impediment();
      if (task && blocked) { stop(); return; }
      button.textContent=text(task?'stop':'play');
      button.disabled=!!blocked;
      rate.disabled=!!task;
      status.textContent=text(blocked||phase);
    }
    async function start(){
      if (task){stop();return;}
      if (impediment()){update();return;}
      const value=input.value.trim();
      if (!value || value.length>1000) {
        phase=value?'length':'empty';update();input.focus();return;
      }
      onStart();
      const current=task={preparing:true,sounding:false};
      phase='rendering';progress.value=0;update();
      try {
        const result=await window.dictation.tactile(value,language.value,Number(rate.value));
        if (current!==task)return;
        current.preparing=false;
        if (result.error || !result.frames?.length) {stop(result.error||'failed');return;}
        const frames=result.frames;
        const last=frames.at(-1);
        const end=last[0]+Math.max(18,last[1]);
        let i=-1;
        phase='playing';update();
        const startAt=performance.now();
        function tick() {
          if (current!==task)return;
          if (impediment() || !document.hasFocus()) {stop();return;}
          const elapsed=performance.now()-startAt;
          if (elapsed>=end) {stop('done');return;}
          progress.value=elapsed/end;
          // Use elapsed time, never a growing queue of stale syllables.
          while (i+1<frames.length && frames[i+1][0]<=elapsed) i++;
          const row=frames[i];
          if (row && elapsed<row[0]+Math.max(18,row[1])) {
            send({...base,velocity:127,gain:row[2],notes:row.slice(3)});
            current.sounding=true;
          } else if (current.sounding) {
            send({...base,notes:[]});current.sounding=false;
          }
          current.timer=setTimeout(tick,15);
        }
        tick();
      } catch {
        if (task===current)stop('failed');
      }
    }
    button.addEventListener('click',start);
    for(const event of ['blur','pagehide','tihulu:leave-dictation'])window.addEventListener(event,()=>stop());
    function reset(){ stop();phase='idle';progress.value=0;update(); }
    input.addEventListener('input',reset);
    language.addEventListener('change',reset);
    update();
    return {update,stop,active:()=>!!task};
  }
  if (typeof module!=='undefined')module.exports={createTactile};
  else window.createTactile=createTactile;
})();
