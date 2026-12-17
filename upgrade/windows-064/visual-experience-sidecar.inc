let alecVisualLocalSearch=null;
function alecVisualPublicAuthorized(){return alecVisualLocal()&&alecMissionAuthorized()&&alecSecurityAvailable()&&(!alecLiveLocked||!!alecLiveId&&alecTrust.authorize({capability:'skill.run',origin:alecLocalOrigin,scope:'live:'+alecLiveId}).allowed);}
async function alecVisualRunPublic(text,mode,signal){
 const query=publicImageIntent(text);
 if(!query||!alecVisualPublicAuthorized()||signal?.aborted)return 0;
 const id=alecLiveUUID(),allowed=()=>alecVisualPublicAuthorized()&&!signal?.aborted;
 // An explicit local request is consent to query the existing public image provider only.
 try{alecSecurityJournal().append({action:'run',resource:'public-wikimedia-image-search',correlation:id,outcome:'recorded'});}catch{return 0;}
 alecVisual().start(mode,id,'alec_visual_search_images');
 let count=0;
 try{const images=await searchVisualImages(query,{signal,allowed});if(allowed()&&images.length)count=await alecVisual().images(images,signal);return count;}
 catch{return 0;}
 finally{alecVisual().end(mode,id,signal?.aborted?'cancelled':count?'verified':'failed');try{alecSecurityJournal().append({action:'run',resource:'public-wikimedia-image-search',correlation:id,outcome:count?'completed':'failed_or_uncertain'});}catch{}}
}
function alecVisualLiveSearch(text){
 if(!publicImageIntent(text)||!alecVisualPublicAuthorized())return false;
 alecVisualLocalSearch?.abort();const ac=new AbortController();alecVisualLocalSearch=ac;
 const generation=alecLiveGeneration;alecLiveCoreInFlight++;
 void alecVisualRunPublic(text,'Live',ac.signal).then(count=>{
  if(ac.signal.aborted||generation!==alecLiveGeneration||!alecLiveLocked)return;
  const message=count?'Mostrei '+count+' imagens reais.':'Não consegui mostrar imagens desta pesquisa.';
  panelNote(message,!count);say(message,count?undefined:'concerned');
 }).finally(()=>{alecLiveCoreInFlight--;if(alecVisualLocalSearch===ac)alecVisualLocalSearch=null;});
 return true;
}
