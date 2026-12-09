'use strict';
const titles={
 en:['Choose a Bluetooth MIDI device','Cancel','Pair with this MIDI device?','Pair'],
 tr:['Bluetooth MIDI cihazı seç','Vazgeç','Bu MIDI cihazı eşleştirilsin mi?','Eşleştir'],
 de:['Bluetooth-MIDI-Gerät auswählen','Abbrechen','Mit diesem MIDI-Gerät koppeln?','Koppeln']
};
function deviceChooser(win,dialog,language) {
  let pending=null;
  const finish=id=>{
    if(!pending)return;
    const request=pending;pending=null;clearTimeout(request.timer);request.callback(id);
  };
  win.webContents.on('select-bluetooth-device',(event,list,callback)=>{
    event.preventDefault();
    if(!pending)pending={callback,shown:false,timer:setTimeout(()=>finish(''),30000)};
    if(!list.length || pending.shown)return;
    const request=pending;request.shown=true;
    const t=titles[language()];
    const devices=list.slice(0,20);
    dialog.showMessageBox(win,{message:t[0],buttons:[t[1],...devices.map(d=>d.deviceName || d.deviceId)],
      cancelId:0,defaultId:0,noLink:true}).then(({response})=>{
      if(pending===request)finish(devices[response-1]?.deviceId || '');
    }).catch(()=>{if(pending===request)finish('');});
  });
  win.once('closed',()=>finish(''));
}
function pairing(session,dialog,getOwner,language) {
  session.setBluetoothPairingHandler((details,callback)=>{
    const win=getOwner();
    if(!win || details.pairingKind==='providePin')return callback({confirmed:false});
    const t=titles[language()];
    dialog.showMessageBox(win,{message:t[2],detail:[details.deviceName,details.pin].filter(Boolean).join(' · '),
      buttons:[t[1],t[3]],cancelId:0,defaultId:0}).then(({response})=>callback({confirmed:response===1}),()=>callback({confirmed:false}));
  });
}
module.exports={deviceChooser,pairing};
