/* Team race v0.31: one independently versioned ledger per tournament.
   Official Matches Section IDs are canonical; Draws is schedule-only. */
'use strict';
let KEY='christmas-party-76621-ledger-v031';
function configureCounter(cfg){const tid=String(cfg.tournamentId??'');if(!/^\d+$/.test(tid)||Number(tid)<=0)throw Error('Norādiet tournamentId config.json');KEY='christmas-party-'+tid+'-ledger-v031'}
const emptyState=()=>({matches:{},section:{},sectionIds:[],sectionOk:false,sectionError:'',sectionAt:0,sectionUnsupported:0,sectionRawCount:0,aliases:{},courtUnresolved:[],drawIds:[],drawPlayers:[],drawPending:0,drawUnsupported:0,drawStages:[],drawOk:false,drawAt:0,courtAt:0,courts:[],error:'',drawError:''});
function readState(){const raw=localStorage.getItem(KEY);if(!raw)return emptyState();const data=JSON.parse(raw);if(!data.matches||typeof data.matches!=='object'||Array.isArray(data.matches))throw Error('Invalid saved ledger');return {...emptyState(),...data}}
function mutate(fn){const run=()=>{const state=readState();fn(state);localStorage.setItem(KEY,JSON.stringify(state));return state};return navigator.locks?navigator.locks.request(KEY,run):Promise.resolve(run())}
function technicalPoints(cfg){const n=cfg.technicalWinPoints??22;return Number.isInteger(n)&&n>=0&&n<=22?n:22}
async function sectionTick(cfg){
 try{
  const base=(cfg.matchesApiBaseUrl||cfg.drawApiBaseUrl||'https://api.rankedin.com/v1/tournament').replace(/\/$/,'');
  const data=await get(base+'/GetMatchesSectionAsync?'+new URLSearchParams({Id:cfg.tournamentId,LanguageCode:'en',IsReadonly:'true'}),9000);
  const parsed=Scoring.sectionMatches(data);
  return await mutate(st=>{
   st.sectionOk=true;st.sectionError='';st.sectionAt=Date.now();st.sectionRawCount=parsed.rawCount;st.sectionUnsupported=parsed.unsupported;
   // A successful but empty response after publication must not erase the
   // cached official results. Flag the response instead.
   if(!parsed.matches.length&&st.sectionIds.length){st.sectionOk=false;st.sectionError='Matches Section: tukša atbilde';return}
   const incoming=new Set(parsed.matches.map(m=>m.id));
   for(const m of parsed.matches){
    const old=st.section[m.id];
    if(old&&Scoring.pairKey(old.a,old.b)!==Scoring.pairKey(m.a,m.b)){
     if(st.matches[m.id])st.matches[m.id].identityConflict=true;
     st.sectionUnsupported++;continue;
    }
    // A transient scheduled response cannot erase an official final.
    if(old?.final&&!m.final)continue;
    st.section[m.id]=m;
    if(m.final)Scoring.ingest(st.matches,m,'section-final',technicalPoints(cfg));
   }
   const missing=st.sectionIds.filter(id=>!incoming.has(id));
   // Preserve already seen fixtures if omitted by a transient partial response;
   // make the discrepancy visible and disallow a final winner celebration.
   st.sectionUnsupported+=missing.length;
   st.sectionIds=Object.keys(st.section);
  });
 }catch(e){return mutate(st=>{st.sectionOk=false;st.sectionError=e.message})}
}
async function liveTick(cfg){
 const courts=validCourts(cfg);if(!courts.length)throw Error('Norādiet laukumu ID config.json');
 const out=await Promise.all(courts.map(async ([slot,id])=>{try{const data=await get(courtUrl(cfg,id));if(!data||!('liveMatch'in data)||String(data.details?.courtId)!==String(id))throw Error('Unexpected scoreboard / court ID');return {slot,id,data,ok:true}}catch(e){return {slot,id,ok:false,error:e.message}}}));
 return mutate(st=>{
  st.courtAt=Date.now();st.error='';st.courtUnresolved=[];
  st.courts=out.map(x=>({slot:x.slot,id:x.id,ok:x.ok,error:x.error,live:!!x.data?.liveMatch,next:!!x.data?.nextMatch,eventState:x.data?.details?.eventState??''}));
  for(const x of out.filter(r=>r.ok)){
   const obs=[['court-final',Scoring.normalizedMatch(x.data.previousMatch,true)],['court-live',Scoring.normalizedMatch(x.data.liveMatch,false)]];
   for(const [source,m] of obs){
    if(!m)continue;
    const canonical=Scoring.resolveCourt(m,st.section,st.aliases,st.matches);
    if(!canonical){
     // An unmatched previous match may belong to another event. Never credit it.
     if(source==='court-live')st.courtUnresolved.push({court:x.slot,id:m.id,a:m.a.name,b:m.b.name});
     continue;
    }
    st.aliases[m.id]=canonical;
    if(st.section[canonical]?.final)continue;
    const s=st.section[canonical],oriented=Scoring.orient(m,s.a,s.b);
    if(oriented)Scoring.ingest(st.matches,{...oriented,id:canonical},source,technicalPoints(cfg));
   }
  }
 });
}
async function fetchDraws(cfg){
 const base=cfg.drawApiBaseUrl.replace(/\/$/,'');
 const classes=await get(base+'/GetClassesAndDrawNamesAsync/?tournamentId='+encodeURIComponent(cfg.tournamentId),9000);
 if(!Array.isArray(classes))throw Error('Draws classes unavailable');
 const grouped=new Map();for(const c of classes)for(const d of c.TournamentDraws||[]){
  const stage=Number(d.Stage),strength=Number(d.Strength);if(!Number.isInteger(stage)||!Number.isInteger(strength)||stage<0||strength<0||!/^\d+$/.test(String(c.Id)))throw Error('Draws: nederīgs posms');
  const j={cid:c.Id,stage,strength,name:d.Name||c.Name||'Draws'};grouped.set(`${c.Id}:${stage}:${strength}`,j);
 }
 const jobs=[...grouped.values()];if(!jobs.length)throw Error('Draws vēl nav publicēti');
 // Fetch ALL stages and strengths, including qualification and consolation brackets.
 const res=await Promise.all(jobs.map(async j=>Scoring.drawMatches(await get(base+'/GetDrawsForStageAndStrengthAsync?'+new URLSearchParams({tournamentClassId:j.cid,drawStrength:j.strength,drawStage:j.stage,isReadonly:'true',language:'en'}),12000))));
 const unique=new Map(),players=new Map();let unsupported=0;
 const stages=res.map((d,i)=>({name:jobs[i].name,stage:jobs[i].stage,strength:jobs[i].strength,matches:d.matches.length,pending:d.pending,pools:d.pools,eliminations:d.eliminations}));
 for(const d of res){for(const m of d.matches){const old=unique.get(m.id);if(!old||Number(m.ready)*2+Number(m.final)>Number(old.ready)*2+Number(old.final))unique.set(m.id,m)}d.players.forEach(p=>players.set(p.id,p));unsupported+=d.unsupported}
 const matches=[...unique.values()];
 return {matches,players:[...players.values()],pending:matches.filter(m=>!m.ready).length,unsupported,stages};
}
function mergeDraw(draw){return mutate(st=>{
 st.drawIds=draw.matches.map(m=>m.id);st.drawPlayers=draw.players;st.drawPending=draw.pending;st.drawUnsupported=draw.unsupported;st.drawStages=draw.stages||[];
 st.drawOk=true;st.drawAt=Date.now();st.drawError='';
 // Draws cells are deliberately NOT used for final scoring.
})}
async function drawTick(cfg){try{return await mergeDraw(await fetchDraws(cfg))}catch(e){await mutate(st=>{st.drawOk=false;st.drawError=e.message});return null}}
function metrics(st,teams,cfg){
 const counted=st.sectionIds.length?Object.fromEntries(Object.entries(st.matches).filter(([id])=>st.sectionIds.includes(id))):st.matches;
 const t=Scoring.totals(counted,teams),roster=Scoring.rosterErrors(teams),missingDraw=st.drawPlayers.filter(p=>Scoring.teamIndex(p,teams)<0);
 const extraMatches=Object.keys(st.matches).filter(id=>st.sectionIds.length&&!st.sectionIds.includes(id));
 const ok=st.courts.filter(c=>c.ok).length,done=st.sectionIds.filter(id=>st.section[id]?.final&&st.matches[id]?.complete).length,total=Math.max(st.sectionIds.length,st.drawIds.length);
 const freshCourt=Date.now()-st.courtAt<20000,freshDraw=Date.now()-st.drawAt<Math.max(90000,(cfg.drawRefreshSeconds||30)*3000),freshSection=Date.now()-st.sectionAt<Math.max(20000,(cfg.matchesRefreshSeconds||5)*3000);
 const allIdle=st.courts.length>0&&st.courts.every(c=>c.ok&&!c.live&&!c.next);
 const ended=!!(st.sectionOk&&freshSection&&freshCourt&&total&&done===total&&allIdle&&st.drawOk&&freshDraw&&!st.drawPending&&!st.drawUnsupported&&!st.sectionUnsupported&&!t.review&&!t.unmatched.length&&!missingDraw.length&&!extraMatches.length&&!roster.length);
 return {...t,roster,missingDraw,extraMatches,ok,done,total,ended,freshCourt,freshDraw,freshSection};
}
function runCollector(cfg,onUpdate){
 // Run the two sources independently so a slow Matches Section request
 // does not freeze court updates. Each loop has its own in-flight guard.
 loop(async()=>{await sectionTick(cfg);onUpdate(readState())},(cfg.matchesRefreshSeconds||5)*1000);
 loop(async()=>{try{const st=await liveTick(cfg);onUpdate(st)}catch(e){await mutate(s=>s.error=e.message);onUpdate(readState())}},(cfg.refreshSeconds||5)*1000);
 loop(async()=>{await drawTick(cfg);onUpdate(readState())},(cfg.drawRefreshSeconds||30)*1000);
}
function monitor(cfg,onUpdate){function update(){onUpdate(readState())}window.addEventListener('storage',e=>{if(e.key===KEY)update()});setInterval(update,5000);update()}
function demoState(tick,teams){
 const st=emptyState();const scores=[42+tick*3,54+tick*2,34+tick*4,26+tick*3,45+tick*2,18+tick*4];let id=0;for(let i=0;i<teams.length;i++){let left=scores[i]||0;while(left>0){const n=Math.min(11,left),rid=String(++id);st.matches[rid]={a:teams[i].players[0],b:teams[i].players[1],complete:false,games:{0:{a:n,b:0}}};left-=n}}
 st.drawIds=Object.keys(st.matches);st.drawOk=true;st.drawAt=st.courtAt=Date.now();return st
}
function statusText(st,v,demoMode=false){
 if(demoMode)return 'DEMONSTRĀCIJA · dati nav īsti';
 const problems=[];
 if(!st.courts.length||!v.freshCourt)problems.push('Nav aktuālu laukumu datu');else if(v.ok<st.courts.length)problems.push('Laukumu savienojuma kļūda');
 if(!st.sectionOk||!v.freshSection)problems.push('Matches Section nav pieejams');
 if(st.sectionUnsupported)problems.push('Jāpārbauda Matches Section');
 if(!st.drawOk||!v.freshDraw)problems.push('Draws nav pieejams');
 if(v.roster.length)problems.push('Jāpārbauda komandas');if(v.review)problems.push(v.review+' jāpārbauda');
 if(v.unmatched.length||v.missingDraw.length)problems.push('Ir spēlētāji bez komandas');
 if(st.courtUnresolved.length)problems.push('Neatpazītas spēles: '+st.courtUnresolved.length);
 if(v.extraMatches.length)problems.push('Spēles ārpus Matches Section');if(st.drawUnsupported)problems.push('Jāpārbauda Draws struktūra');
 return problems.join(' · ')||'Rankedin · '+v.ok+'/'+st.courts.length+' laukumi · '+new Date(st.courtAt).toLocaleTimeString('lv-LV');
}
