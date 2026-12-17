let alecLocationInstance,alecLocationSettingBusy=false,alecLocationSettingRevision=0,alecLocationSettingTail=Promise.resolve();
function alecLocationLocal(){return process.platform==='win32'&&!alecContext.getStore()&&!update.installing&&!!config.onboarded&&(!alecLiveLocked||!!alecLiveId&&alecTrust.authorize({capability:'skill.run',origin:alecLocalOrigin,scope:'live:'+alecLiveId}).allowed);}
function alecLocation(){return alecLocationInstance??=createLocationService({enabled:()=>config.alecLocationConsent===true&&!alecLocationSettingBusy,local:alecLocationLocal,audit:event=>alecSecurityJournal().append(event)});}
function alecLocationForRequest(signal){
 const request=alecLiveLocked?alecLiveTranscript?.currentUserText||turnWords:turnWords;
 if(!locationRequest(request)||alecUnifiedTask)return {available:false,status:'observed',reason:'location_request_required',note:'Usa a localização apenas quando o pedido actual do utilizador depende dela.'};
 return alecLocation().read(signal);
}
