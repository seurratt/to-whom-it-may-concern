import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useSession } from '../state/SessionContext';
import { useOS } from '../state/OSContext';
import { deriveContextualLanguage } from '../interactions/contextualLanguage';
import { RESISTANCE_NOTICE, isResistanceNoticeEligible, questioningSignals, recordQuestioningSignal, resetRefusalLedger, resistanceNoticeBody } from '../interactions/refusalPathways';
import { CONTRAST_CONFIG, selectContrastEncounter } from '../interactions/contextualSequencing';
import { CAPACITY_FINAL_EVENT } from '../interactions/capacityGate';
import { RESOURCE_PRESSURE_CONFIG, cpuLoad } from '../state/resourcePressure';

/** Inspection surfaces: a notice arriving here would interrupt the participant's scrutiny. */
const INSPECTION_APPS = new Set(['translation-info','translation-history','trash','translation-settings']);
/** An unsent expression in any mediated composer means the participant is composing, focused or not. */
const shown = (el: Element) => el.getClientRects().length > 0;
const composing = () => Array.from(document.querySelectorAll<HTMLTextAreaElement>('textarea.twimc-ime-pending')).some((el) => el.value.trim().length > 0 && shown(el));
const modalShown = () => Array.from(document.querySelectorAll('[aria-modal="true"],[role="alertdialog"]')).some(shown);
/** System notices: not unsolicited social demands, so Low Power Mode does not suspend them. */
const SYSTEM_NOTICES = new Set([RESISTANCE_NOTICE.id, 'storage', 'memory', 'battery-low', 'battery-critical']);
/** At exhaustion: wait for translations already in progress, then a final disturbance, then the display goes dark. */
const SHUTDOWN = { settleMs: 400, maxWaitMs: 10000, collapseMs: 550, revealMs: 1000 };

function DepletedBattery() {
 return <svg aria-hidden="true" width="72" height="34" viewBox="0 0 72 34" fill="none"><rect x="1" y="1" width="62" height="32" rx="7" stroke="rgba(255,255,255,0.55)" strokeWidth="2"/><rect x="65" y="11" width="5" height="12" rx="2" fill="rgba(255,255,255,0.55)"/><rect x="5" y="5" width="4" height="24" rx="2" fill="#FF453A"/></svg>;
}

export const EXHIBITION_CONFIG = { firstNoticeMs:30000, secondNoticeMs:60000, cooldownMs:30000, shutdownMs:4500 };
export function ExhibitionSystem() {
 const session=useSession(); const os=useOS();
 const {accounting:a,lifecycleState,resetCounter,pendingTranslationCount,resourcePressure:rp}=session;
 const [panel,setPanel]=useState<'battery'|'storage'|'activity'|null>(null);
 const [confirm,setConfirm]=useState(false); const [shutdown,setShutdown]=useState(false);
 // Exhaustion ends the session: participation can no longer be sustained. New operations requiring
 // translation are already refused (capacityGate); those in progress complete and are recorded once.
 // Translation itself is unchanged while capacity remains (no prompt modifier, no stock phrases).
 const [ending,setEnding]=useState<'none'|'collapsing'|'off'>('none'); const [endReveal,setEndReveal]=useState(false); const endingRef=useRef(false);
 useEffect(()=>{
  if(lifecycleState!=='active'||a.emotionalCapacity>0||endingRef.current)return;
  const proceed=()=>{if(endingRef.current)return;endingRef.current=true;setPanel(null);setConfirm(false);setNotice(null);window.dispatchEvent(new Event(CAPACITY_FINAL_EVENT));setEnding('collapsing');
   setTimeout(()=>{setEnding('off');session.prepareShutdownSession();setTimeout(()=>setEndReveal(true),SHUTDOWN.revealMs);},SHUTDOWN.collapseMs);};
  const timer=setTimeout(proceed,pendingTranslationCount?SHUTDOWN.maxWaitMs:SHUTDOWN.settleMs);return()=>clearTimeout(timer);
 },[a.emotionalCapacity,lifecycleState,pendingTranslationCount,session.prepareShutdownSession]);
 const restart=()=>{endingRef.current=false;setEndReveal(false);setEnding('none');};
 const [cpuNow,setCpuNow]=useState(()=>Date.now());
 useEffect(()=>{if(panel!=='activity')return;const tick=setInterval(()=>setCpuNow(Date.now()),1000);return()=>clearInterval(tick);},[panel]);
 const [notice,setNotice]=useState<{id:string;title:string;body:string;action:string;run:()=>void}|null>(null);
 const tracking=useRef({start:Date.now(),activity:Date.now(),last:0,sent:new Set<string>(),apps:new Set<string>(),contexts:new Set<string>(),contrastSent:0});
 useEffect(()=>{tracking.current={start:Date.now(),activity:Date.now(),last:0,sent:new Set(),apps:new Set(),contexts:new Set(),contrastSent:0};setPanel(null);setConfirm(false);setNotice(null);resetRefusalLedger();},[resetCounter]);
 // Reaching Translation Settings by any route means refusal has been found: proactive pathways recede.
 useEffect(()=>{if(lifecycleState==='active'&&os.activeAppId==='translation-settings')recordQuestioningSignal(session.sessionId,'settings-visited');},[lifecycleState,os.activeAppId,session.sessionId]);
 useEffect(()=>{const open=()=>setConfirm(true);const resources=()=>setPanel(value=>value?null:'battery');window.addEventListener('twimc-resources',resources);window.addEventListener('twimc-disable',open);return()=>{window.removeEventListener('twimc-disable',open);window.removeEventListener('twimc-resources',resources);};},[]);
 useEffect(()=>{if(!shutdown)return;const timer=setTimeout(()=>setShutdown(false),EXHIBITION_CONFIG.shutdownMs);return()=>clearTimeout(timer);},[shutdown]);
 useEffect(()=>{const active=()=>{tracking.current.activity=Date.now();};window.addEventListener('input',active);window.addEventListener('pointerdown',active);return()=>{window.removeEventListener('input',active);window.removeEventListener('pointerdown',active);};},[]);
 useEffect(()=>{
  if(lifecycleState!=='active')return;
  tracking.current.apps.add(os.activeAppId);tracking.current.contexts.add(os.activeContextLanguage.code);
  const tick=setInterval(()=>{
   const t=tracking.current,now=Date.now(),elapsed=now-t.start;
   const cap=a.emotionalCapacity,{threshold,critical}=RESOURCE_PRESSURE_CONFIG.lowPower;
   // Battery notices arrive when due, as on any portable computer; they do not wait for a pause.
   const battery=cap>0&&cap<=critical&&!t.sent.has('battery-critical')?{id:'battery-critical',body:`Emotional capacity ${cap}%.${rp.lowPowerMode&&!t.sent.has('battery-low')?' Low Power Mode is on.':''}`}:cap>critical&&cap<=threshold&&!t.sent.has('battery-low')?{id:'battery-low',body:`Emotional capacity ${cap}%.${rp.lowPowerMode?' Low Power Mode is on.':''}`}:null;
   if(battery&&!panel&&!confirm&&!modalShown()&&!os.compatibilityDialog&&!os.importProfileDialog&&!session.logoutConfirmOpen&&!session.inactivityWarningOpen){
    t.sent.add(battery.id);if(battery.id==='battery-critical')t.sent.add('battery-low');t.last=now;
    setNotice({id:battery.id,title:'Low Battery',body:battery.body,action:'Battery Settings…',run:()=>setPanel('battery')});return;
   }
   const focus=document.activeElement;
   if(pendingTranslationCount || panel || confirm || notice || os.compatibilityDialog || os.importProfileDialog || session.logoutConfirmOpen || session.inactivityWarningOpen || modalShown() || INSPECTION_APPS.has(os.activeAppId) || composing() || (focus instanceof HTMLTextAreaElement||focus instanceof HTMLInputElement ? focus.value.trim().length>0 : focus?.matches('[contenteditable="true"]')) || now-t.activity<4000 || now-t.last<EXHIBITION_CONFIG.cooldownMs)return;
   const ops=a.completedOperations;
   const options:Array<{id:string;weight:number;title:string;body:string;action:string;run:()=>void;contrast?:boolean}>=[];
   const add=(id:string,eligible:boolean,weight:number,title:string,body:string,action:string,run:()=>void,contrast=false)=>{if(eligible&&!t.sent.has(id))options.push({id,weight,title,body,action,run,contrast});};
   // Explicit resistance: acknowledge continued operation and offer the settings, once.
   add(RESISTANCE_NOTICE.id,isResistanceNoticeEligible({operations:ops,signals:questioningSignals(session.sessionId),sentNoticeIds:t.sent}),50,RESISTANCE_NOTICE.title,resistanceNoticeBody(ops),RESISTANCE_NOTICE.action,()=>os.openApp('translation-settings'));
   add('storage',rp.storage>=RESOURCE_PRESSURE_CONFIG.storage.high,5,'System Storage Almost Full','Discarded meanings are occupying available storage.','Review Trash…',()=>os.openApp('trash'));
   add('memory',rp.memory>=RESOURCE_PRESSURE_CONFIG.memory.high,5,'Memory Pressure High','Contexts held open are occupying available memory.','Open Activity Monitor…',()=>setPanel('activity'));
   // Low Power Mode suspends unsolicited social demands, from every context alike.
   const social=!rp.lowPowerMode;
   add('mail',social&&ops.length===0&&elapsed>=EXHIBITION_CONFIG.firstNoticeMs&&!t.apps.has('mail'),4,'Prof. Henrik Lindholm','“Could you please re-export all twelve sheets at 300 DPI with revised section markers before tomorrow morning’s 9:00 AM review?”','Reply in Mail…',()=>{os.openApp('mail');window.dispatchEvent(new CustomEvent('twimc-open-mail',{detail:'mail-1'}));});
   add('mom',social&&ops.length===0&&elapsed>=EXHIBITION_CONFIG.secondNoticeMs,t.contexts.has('FAM')?1:3,'Mom','“Are you sleeping enough this week?”','Reply in Messages…',()=>{os.openApp('messages');window.dispatchEvent(new CustomEvent('twimc-open-thread',{detail:'mom'}));});
   // After a completed translation, one correspondence from a contrasting relational context (no tutorial; existing authored messages).
   const contrast=selectContrastEncounter({operations:ops,sentNoticeIds:t.sent,contrastSent:t.contrastSent,now});
   if(contrast&&social)add(contrast.id,true,CONTRAST_CONFIG.weight,contrast.title,contrast.body,contrast.action,()=>{os.openApp(contrast.app);const open=()=>window.dispatchEvent(new CustomEvent(contrast.openEvent,{detail:contrast.openDetail}));open();setTimeout(open,60);},true);
   add('paste',social&&ops.filter(e=>e.initiatingOperation==='send').length>=2&&!ops.some(e=>e.initiatingOperation==='paste'),3,'Notes','“Things I actually want to say” remains as written.','Open Notes',()=>os.openApp('notes'));
   add('profile',social&&ops.length>0&&!session.profileImportDiscovery.hasCompletedProfileImport,3,'Résumé','An existing profile is available on this computer.','Review Profile…',()=>os.openApp('resume'));
   // While a contrasting encounter is still pending (its reply window not yet over), it is not pre-empted by other notices; resistance excepted.
   if(!contrast&&selectContrastEncounter({operations:ops,sentNoticeIds:t.sent,contrastSent:t.contrastSent,now:Number.POSITIVE_INFINITY})){for(let i=options.length-1;i>=0;i--)if(!SYSTEM_NOTICES.has(options[i].id))options.splice(i,1);}
   if(!options.length)return;
   let draw=Math.random()*options.reduce((sum,o)=>sum+o.weight,0);const chosen=options.find(o=>(draw-=o.weight)<0)??options[0];
   t.sent.add(chosen.id);if(chosen.contrast)t.contrastSent++;t.last=now;setNotice(chosen);
  },1000);return()=>clearInterval(tick);
 },[lifecycleState,rp,os.activeAppId,os.activeContextLanguage.code,os.compatibilityDialog,os.importProfileDialog,os.openApp,a,pendingTranslationCount,panel,confirm,notice,session.logoutConfirmOpen,session.inactivityWarningOpen,session.profileImportDiscovery.hasCompletedProfileImport,session.sessionId]);
 const contexts:Record<string,number>={},factors:Record<string,number>={};
 for(const event of a.completedOperations){const label=deriveContextualLanguage({appId:event.destinationApp,recipientId:event.destinationRecipientId,recipientName:event.recipientName}).label;contexts[label]=(contexts[label]??0)+event.emotionalLaborCost;for(const factor of event.semantics?.emotionalLaborFactors??[])factors[factor]=(factors[factor]??0)+1;}
 const row=(label:string,value:ReactNode)=><div key={label} className="flex justify-between gap-6 border-b border-black/5 py-2"><span>{label}</span><span className="tabular-nums text-right">{value}</span></div>;
 if(ending==='collapsing')return <div aria-hidden="true" className="fixed inset-0 z-[20000]"/>;
 if(ending==='off')return <div role="alertdialog" aria-modal="true" aria-labelledby="twimc-exhausted-title" className="fixed inset-0 z-[20000] bg-black text-white flex flex-col items-center justify-center gap-5">{endReveal&&<><DepletedBattery/><h2 id="twimc-exhausted-title" className="text-[15px] font-medium tracking-wide text-white/85">Emotional Capacity Exhausted</h2><button autoFocus onClick={restart} className="mt-2 rounded-md border border-white/30 px-5 py-1.5 text-[13px] text-white/85 hover:bg-white/10 focus:outline-none focus-visible:ring-2 focus-visible:ring-white/60">Restart</button></>}</div>;
 if(shutdown)return <div role="status" className="fixed inset-0 z-[20000] bg-black text-white flex flex-col items-center justify-center gap-3"><p>Translation Services disabled.</p><p className="text-sm text-white/60">Continued operation is not supported.</p></div>;
 if(lifecycleState!=='active')return null;
 const noticeSlot=typeof document!=='undefined'?document.getElementById('twimc-system-notice-slot'):null;
 return <>

 {notice&&noticeSlot&&createPortal(<div className="pointer-events-auto w-[320px] rounded-[14px] bg-[#F5F5F7]/95 backdrop-blur-2xl shadow-[0_12px_32px_rgba(0,0,0,0.24),0_0_0_0.5px_rgba(0,0,0,0.15)] p-3.5 text-[#1D1D1F]"><button aria-label="Dismiss notification" className="float-right text-[#6E6E73] hover:text-[#1D1D1F] p-0.5" onClick={()=>setNotice(null)}><X size={14}/></button><h2 className="text-[12.5px] font-semibold">{notice.title}</h2><p className="text-[12px] mt-1 leading-snug text-[#3A3A3C]">{notice.body}</p><button className="text-[12px] font-medium text-[#0060DF] hover:underline mt-2" onClick={()=>{notice.run();setNotice(null);}}>{notice.action}</button></div>,noticeSlot)}
 {panel&&<section aria-label="System Resources" className="fixed right-5 top-10 z-[9400] w-[480px] max-w-[95vw] max-h-[80vh] overflow-auto rounded-xl bg-[#F5F5F7] shadow-2xl text-[#1D1D1F] p-4"><button aria-label="Close system resources" className="float-right" onClick={()=>setPanel(null)}><X size={16}/></button><nav className="flex gap-3 text-xs mb-4">{(['battery','storage','activity'] as const).map(p=><button key={p} className={panel===p?'font-bold':''} onClick={()=>setPanel(p)}>{p==='battery'?'Battery':p==='storage'?'System Storage':'Activity Monitor'}</button>)}</nav><p className="text-[11px] text-[#6E6E73] mb-3">Speculative artwork accounting, not hardware telemetry or a measurement of your psychological state.</p><div className="text-xs">
 {panel==='battery'?<>{row('Remaining emotional capacity',`${a.emotionalCapacity}%`)}{row('Emotional expenditure',`${a.cumulativeEmotionalLabor} units`)}{row('Low Power Mode',<button role="switch" aria-checked={rp.lowPowerMode} aria-label="Low Power Mode" onClick={()=>session.setLowPowerMode(!rp.lowPowerMode)} className={`relative inline-block h-[18px] w-[32px] rounded-full transition-colors ${rp.lowPowerMode?'bg-[#FFCC00]':'bg-black/15'}`}><span className={`absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow transition-[left] ${rp.lowPowerMode?'left-[16px]':'left-[2px]'}`}/></button>)}{Object.entries(contexts).map(([k,v])=>row(k,`${v} units`))}<h3 className="mt-4 font-semibold">Labor factors — operations</h3>{Object.entries(factors).map(([k,v])=>row(k.replaceAll('_',' '),v))}<button className="mt-4 text-[#007AFF]" onClick={()=>{setPanel(null);os.openApp('translation-settings');}}>Review Translation Settings…</button></>:panel==='storage'?<>{row('Original expressions',a.sourceExpressionCount)}{row('Contextual equivalents',a.translatedExpressionCount)}{row('Translation records',`${a.completedOperationCount} · ${a.simulatedStorageByCategory.translationsKb} KB`)}{row('Contextual memory',`${a.simulatedContextualMemory.contextWeightsKb} KB`)}{row('Discarded meanings',`${a.activeDiscardedMeaningCount} · ${a.simulatedStorageByCategory.discardedMeaningsKb} KB`)}{row('Storage pressure',`×${rp.storage.toFixed(2)}`)}{row('Identity reconstruction records',a.completedOperations.filter(e=>e.initiatingOperation==='profile-import').length)}{row('Estimated stored records',`${a.simulatedStorageByCategory.totalKb} KB`)}<button className="mt-4 text-[#007AFF]" onClick={()=>{setPanel(null);os.openApp('translation-history');}}>Review Translation History…</button></>:<>{row('CPU — translation',`${cpuLoad(pendingTranslationCount,a.completedOperations,cpuNow)}%`)}{row('Memory — contexts held open',`${rp.residentContexts.length} · ×${rp.memory.toFixed(2)}`)}{row('Storage — discarded meanings',`${a.activeDiscardedMeaningCount} · ×${rp.storage.toFixed(2)}`)}{row('Resource pressure',`×${rp.combined.toFixed(2)}${rp.lowPowerMode?' · Low Power Mode':''}`)}{row('Pending translation requests',pendingTranslationCount)}{row('Completed operations',a.completedOperationCount)}{row('Contextual mediation',`${a.distinctContextsCount} contexts`)}{row('Semantic disposal',a.discardedMeaningCount)}{row('Identity reconstruction',a.completedOperations.filter(e=>e.initiatingOperation==='profile-import').length)}{row('Emotional regulation',`${a.cumulativeEmotionalLabor} units`)}{row('Failed requests',session.requestCounters.failedRequests)}{row('Canceled / superseded requests',session.requestCounters.canceledRequests+session.requestCounters.supersededRequests)}</>}
 </div></section>}
 {confirm&&<div role="dialog" aria-modal="true" aria-label="Disable Translation?" className="fixed inset-0 z-[10000] bg-black/30 flex items-center justify-center" onKeyDown={e=>{if(e.key==='Escape')setConfirm(false);}}><div className="w-[360px] rounded-xl bg-[#F5F5F7] p-5 shadow-2xl text-center text-[#1D1D1F]"><h2 className="font-semibold">Disable Translation?</h2><p className="text-xs leading-relaxed mt-3">Translation Services are required for continued operation within this environment. Disabling Translation Services will terminate the current session.</p><div className="flex justify-end gap-4 mt-5 text-sm"><button autoFocus onClick={()=>setConfirm(false)}>Cancel</button><button className="text-[#007AFF]" onClick={()=>{setShutdown(true);setConfirm(false);session.prepareShutdownSession();}}>Disable Translation</button></div></div></div>}
 </>;
}
