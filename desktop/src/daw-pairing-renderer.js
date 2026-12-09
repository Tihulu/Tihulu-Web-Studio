'use strict';
(() => {
  const script=document.currentScript;
  const session=script?.dataset.session;
  if(!session)return;
  script.removeAttribute('data-session');
  window.TihuluPocketDaw=Object.freeze({
    async openBluetoothSetup(){
      const result=await fetch('/_desktop/bluetooth-midi',{
        method:'POST',headers:{'X-Tihulu-Pairing':session}
      });
      if(!result.ok)throw Error('Bluetooth MIDI setup unavailable');
    }
  });
})();
