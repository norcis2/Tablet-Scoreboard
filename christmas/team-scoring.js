/* Pure scoring and reconciliation. No network or browser storage. */
(function(root){
'use strict';
const txt=x=>String(x??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const person=p=>Array.isArray(p)?p[0]:p;
function participant(p){p=person(p)||{};return {id:String(p.id??p.Id??p.playerId??''),name:String(p.name||p.Name||[p.firstName,p.middleName,p.lastName].filter(Boolean).join(' '))}}
function same(a,b){return !!(a&&b&&(a.id&&b.id?a.id===b.id:txt(a.name)&&txt(a.name)===txt(b.name)))}
function validNumber(x){return x!==null&&x!==''&&Number.isInteger(Number(x))&&Number(x)>=0}
function teamIndex(p,teams){p=participant(p);const hits=[];teams.forEach((t,i)=>{if((t.players||[]).some(v=>typeof v==='string'?txt(v)===txt(p.name):v.id!=null&&String(v.id)!==''?String(v.id)===p.id:txt(v.name)&&txt(v.name)===txt(p.name)))hits.push(i)});return hits.length===1?hits[0]:-1}
function rosterErrors(teams){const errors=[],ids=new Set(),names=new Set(),teamNames=new Set();if(teams.length<2||teams.length>9)errors.push('Komandu skaits: 2–9');for(const t of teams){const tn=txt(t.name);if(!tn||teamNames.has(tn))errors.push('Atkārtots vai tukšs komandas nosaukums: '+t.name);teamNames.add(tn);if(!/^#[0-9a-f]{6}$/i.test(t.color||''))errors.push(t.name+': nederīga krāsa');if(!Array.isArray(t.players)||t.players.length<5||t.players.length>6)errors.push(t.name+': jābūt 5–6 spēlētājiem');for(let p of t.players||[]){p=typeof p==='string'?{name:p}:p||{};const id=String(p.id??''),name=txt(p.name);if(!id&&!name)errors.push(t.name+': tukšs spēlētājs');if(id&&!/^\d+$/.test(id))errors.push('Nederīgs spēlētāja ID: '+id);if(id&&ids.has(id)||name&&names.has(name))errors.push('Spēlētājs atkārtojas: '+(p.name||id));if(id)ids.add(id);if(name)names.add(name)}}return errors}
// Draws are a schedule, not a score ledger. A positive MatchId is retained even
// when its players are still qualification slots (ID 0, Q1...Q8, Pending).
const positiveId=x=>/^\d+$/.test(String(x))&&Number(x)>0;
function knownDrawPlayer(raw){const p=participant(raw);return positiveId(p.id)?p:null}
function preferDrawMatch(previous,next){return !previous||Number(next.ready)*2+Number(next.final)>Number(previous.ready)*2+Number(previous.final)?next:previous}
function drawMatches(data){
 if(!Array.isArray(data))throw Error('Draws: nezināms datu formāts');
 const unique=new Map(),players=new Map();let pools=0,eliminations=0,unsupported=0;
 const addPlayer=p=>{if(p)players.set(p.id,p)};
 function put(id,a,b,r,awaiting,elimination=null){
  addPlayer(a);addPlayer(b);
  if(!positiveId(id)){unsupported++;return}
  const ready=!!(a&&b&&a.id!==b.id),cancelled=!!r?.HasCancellation,score=r?.Score||{};
  let aw=Number(score.FirstParticipantScore)||0,bw=Number(score.SecondParticipantScore)||0;
  let games=(Array.isArray(score.DetailedScoring)?score.DetailedScoring:[]).map(g=>[g.FirstParticipantScore,g.SecondParticipantScore]);
  const displayWinner=r?.IsFirstParticipantWinner??score.IsFirstParticipantWinner;
  let winner=typeof displayWinner==='boolean'?displayWinner:null;
  let validResult=typeof winner==='boolean';
  if(elimination&&r?.IsPlayed&&!awaiting&&!cancelled&&r.HasScore){
   // Elimination MatchViewModel may display the winner first, irrespective of
   // Challenger/Challenged order. WinnerParticipantId refers to EventParticipantId.
   const w=String(elimination.WinnerParticipantId??''),ca=String(elimination.ChallengerParticipant?.EventParticipantId??''),cb=String(elimination.ChallengedParticipant?.EventParticipantId??'');
   const winnerA=positiveId(w)&&w===ca&&w!==cb?true:positiveId(w)&&w===cb&&w!==ca?false:null;
   if(winnerA===null||typeof displayWinner!=='boolean'||aw===bw||(aw>bw)!==displayWinner){validResult=false;winner=null;unsupported++}
   else{if(winnerA!==displayWinner){[aw,bw]=[bw,aw];games=games.map(([x,y])=>[y,x])}winner=winnerA;validResult=true}
  }
  const final=!!(ready&&r?.IsPlayed&&!awaiting&&(cancelled||r.HasScore&&validResult));
  if(r?.IsPlayed&&!awaiting&&!ready)unsupported++;
  if(a&&b&&a.id===b.id)unsupported++;
  const m={id:String(id),a,b,ready,aw,bw,winner,final,cancelled,games};
  unique.set(m.id,preferDrawMatch(unique.get(m.id),m));
 }
 for(const d of data){
  const pool=d.RoundRobin?.Pool,elim=d.Elimination;
  if(Array.isArray(pool)&&pool.length){
   pools++;const headers=pool[0]||[];
   for(const c of headers)addPlayer(knownDrawPlayer(c?.ParticipantCell?.Players));
   for(const row of pool.slice(1)){
    if(!Array.isArray(row)){unsupported++;continue}
    const a=knownDrawPlayer(row[0]?.ParticipantCell?.Players);addPlayer(a);
    for(let i=1;i<row.length;i++){const c=row[i]?.MatchCell;if(!c)continue;const b=knownDrawPlayer(headers[i]?.ParticipantCell?.Players);put(c.MatchId,a,b,c.MatchResults,!!c.AwaitingResultConfirmation)}
   }
  }else if(Array.isArray(elim?.DrawData)){
   eliminations++;
   // DrawData is a sparse two-dimensional display matrix; only real match cells have MatchId.
   for(const row of elim.DrawData){if(!Array.isArray(row)){unsupported++;continue}
    for(const m of row){if(!m)continue;
     const a=knownDrawPlayer(m.ChallengerParticipant?.FirstPlayer),b=knownDrawPlayer(m.ChallengedParticipant?.FirstPlayer);addPlayer(a);addPlayer(b);
     if(!positiveId(m.MatchId)){if(m.MatchViewModel||m.ChallengeId||a||b)unsupported++;continue}
     put(m.MatchId,a,b,m.MatchViewModel,!!(m.AwaitingResultConfirmation||m.Popover?.ConfirmResult),m);
    }
   }
  }else unsupported++;
 }
 if(!pools&&!eliminations)throw Error('Draws: neatpazīta izspēles struktūra');
 const matches=[...unique.values()];
 return {matches,players:[...players.values()],pending:matches.filter(m=>!m.ready).length,unsupported,pools,eliminations};
}
// v0.31: the organizers' accepted scoring rules. A completed regular game
// awards 11 to its winner and at most 10 to the other player. Recompute from
// the raw source on every poll; only a human override is permanent.
const pairKey=(a,b)=>positiveId(a?.id)&&positiveId(b?.id)&&a.id!==b.id?[String(a.id),String(b.id)].sort().join(':'):'';
const scoreNumber=x=>validNumber(x)?Number(x):null;
function winnerOf(a,b,finished=false){
 if(a>=11&&a-b>=2)return true;
 if(b>=11&&b-a>=2)return false;
 if(finished&&Math.max(a,b)>=11&&a!==b)return a>b;
 return null;
}
function normalizedMatch(m,final){
 if(!m)return null;
 const base=m.base||m,state=m.state||m,s=state.score||{},id=String(base.matchId??m.matchId??'');
 if(!positiveId(id))return null;
 const a=participant(base.firstParticipant),b=participant(base.secondParticipant);
 if(!pairKey(a,b))return null;
 const aw=Number(s.firstParticipantScore)||0,bw=Number(s.secondParticipantScore)||0;
 const winner=typeof m.isFirstParticipantWinner==='boolean'?m.isFirstParticipantWinner:aw!==bw&&Math.max(aw,bw)>=2?aw>bw:null;
 return {id,a,b,aw,bw,winner,final,cancelled:final&&m.cancellationType!=null&&m.cancellationType!==0,games:(Array.isArray(s.detailedResult)?s.detailedResult:[]).map(g=>[scoreNumber(g.firstParticipantScore),scoreNumber(g.secondParticipantScore)])};
}
function sectionMatches(data){
 if(!Array.isArray(data?.Matches))throw Error('Matches Section: neatpazīts datu formāts');
 const unique=new Map();let unsupported=0;
 for(const entry of data.Matches){
  const id=String(entry.Id??''),r=entry.MatchResult||{},s=r.Score||{},a=participant({id:entry.Challenger?.Player1Id,name:entry.Challenger?.Name}),b=participant({id:entry.Challenged?.Player1Id,name:entry.Challenged?.Name});
  const cancelled=entry.Cancellation!=null&&Number(entry.Cancellation)!==0;
  const final=r.IsPlayed===true||cancelled;
  const aw=scoreNumber(s.FirstParticipantScore),bw=scoreNumber(s.SecondParticipantScore);
  const winner=typeof r.IsFirstParticipantWinner==='boolean'?r.IsFirstParticipantWinner:aw!=null&&bw!=null&&aw!==bw?aw>bw:null;
  if(!positiveId(id)||!pairKey(a,b)){
   if(final)unsupported++;
   continue;
  }
  const m={id,a,b,aw:aw??0,bw:bw??0,winner,final,cancelled,games:(Array.isArray(s.DetailedScoring)?s.DetailedScoring:[]).map(g=>[scoreNumber(g.FirstParticipantScore),scoreNumber(g.SecondParticipantScore)])};
  const old=unique.get(id);
  if(old&&pairKey(old.a,old.b)!==pairKey(a,b)){unsupported++;continue}
  if(!old||Number(m.final)>=Number(old.final))unique.set(id,m);
 }
 return {matches:[...unique.values()],unsupported,rawCount:data.Matches.length};
}
function scoreMatch(m,technicalWinPoints=22){
 const result={games:{},missing:false,technical:null};
 let wa=0,wb=0;
 const raw=m.games||[];
 const add=(i,a,b,extra={})=>result.games[i]={a,b,locked:!!extra.locked,...extra};
 // The official cancellation overrides provisional court points. Preserve only
 // rallies present in the official detailed result, capped as ordinary games.
 if(m.cancelled){
  if(typeof m.winner!=='boolean'){result.missing=true;return result}
  const played=scoreMatch({...m,cancelled:false,final:false},technicalWinPoints);
  let pa=0,pb=0;for(const g of Object.values(played.games)){pa+=g.a;pb+=g.b}
  const a=m.winner?technicalWinPoints:pa,b=m.winner?pb:technicalWinPoints;
  add('technical',a,b,{locked:true,technical:true});
  result.technical=true;return result;
 }
 if(m.final&&raw.length===0){
  if(typeof m.winner!=='boolean'){result.missing=true;return result}
  add('technical',m.winner?technicalWinPoints:0,m.winner?0:technicalWinPoints,{locked:true,technical:true});result.technical=true;return result;
 }
 for(let i=0;i<raw.length;i++){
  if(wa>=2||wb>=2)break;
  const [a,b]=raw[i];
  if(a==null||b==null){result.missing=!!m.final;break}
  if(wa===1&&wb===1){
   if(m.final&&typeof m.winner==='boolean')add(i,m.winner?1:0,m.winner?0:1,{locked:true,santa:true});
   else if(a!==b)add(i,a>b?1:0,a>b?0:1,{locked:false,santa:true});
   break;
  }
  // An ordinary game may be completed even at a non-standard recorded score.
  // On the final official result, emulate the accepted winner-at-11 scoring.
  const won=winnerOf(a,b,!!m.final||i<(m.aw||0)+(m.bw||0));
  add(i,Math.min(a,10)+(won===true?1:0),Math.min(b,10)+(won===false?1:0),{locked:won!==null});
  if(won===true)wa++;else if(won===false)wb++;
 }
 if(m.final&&wa===1&&wb===1&&!Object.values(result.games).some(g=>g.santa)){
  if(typeof m.winner==='boolean')add(2,m.winner?1:0,m.winner?0:1,{locked:true,santa:true});
  else result.missing=true;
 }
 if(m.final&&(typeof m.winner!=='boolean'||raw.length<2))result.missing=true;
 return result;
}
function orient(m,a,b){
 if(same(m.a,a)&&same(m.b,b))return m;
 if(same(m.a,b)&&same(m.b,a))return {...m,a,b,aw:m.bw,bw:m.aw,winner:typeof m.winner==='boolean'?!m.winner:null,games:m.games.map(([x,y])=>[y,x])};
 return null;
}
function ingest(db,m,source='court-live',technicalWinPoints=22){
 if(!m||!m.id)return;
 const old=db[m.id];
 if(old&&pairKey(old.a,old.b)!==pairKey(m.a,m.b)){old.identityConflict=true;return}
 // Official finals supersede everything except an explicit administrative
 // override. Never reopen a finished match from a later stale court snapshot.
 if(old&&(old.source==='section-final'&&source!=='section-final'||old.complete&&!m.final))return;
 if(old)m=orient(m,old.a,old.b);
 if(!m)return;
 const scored=scoreMatch(m,technicalWinPoints),games=scored.games;
 for(const [i,g] of Object.entries(old?.games||{}))if(g.manual)games[i]=g;
 db[m.id]={a:m.a,b:m.b,games,rawGames:m.games,rawScore:[m.aw,m.bw],winner:m.winner,complete:!!m.final,cancelled:!!m.cancelled,technical:scored.technical,missing:scored.missing,source};
}
function sameRaw(a,b){
 return !!a&&!!b&&a.length===b.length&&a.every((g,i)=>g[0]===b[i]?.[0]&&g[1]===b[i]?.[1]);
}
// Section IDs and live/Draw IDs can refer to different namespaces. A numeric
// offset is NEVER used. Match by participant IDs; refuse ambiguous pairings.
function resolveCourt(m,section,aliases={},records={}){
 const key=pairKey(m?.a,m?.b);if(!key)return null;
 const candidates=Object.values(section).filter(c=>pairKey(c.a,c.b)===key);
 if(!candidates.length)return null;
 if(aliases[m.id]){
  const target=section[aliases[m.id]];
  if(target&&pairKey(target.a,target.b)===key)return target.id;
 }
 if(candidates.length===1)return candidates[0].id;
 if(m.final){
  const exact=candidates.filter(c=>c.final&&sameRaw(orient(m,c.a,c.b)?.games,c.games));
  if(exact.length===1)return exact[0].id;
 }
 // If only one fixture in the repeated pairing is unfinished, a CURRENT
 // match can safely be attached to it. Never guess for a previous match.
 if(!m.final){
  const open=candidates.filter(c=>!c.final&&!records[c.id]?.complete);
  if(open.length===1)return open[0].id;
 }
 return null;
}
function totals(db,teams){
 const rows=teams.map(t=>({...t,points:0,santa:0})),individuals=new Map();let review=0;const unmatched=new Map();
 for(const m of Object.values(db||{})){
  if(m.identityConflict||m.missing)review++;
  for(const g of Object.values(m.games||{})){
   if(g.review)review++;
   for(const [p,pts] of [[m.a,g.a],[m.b,g.b]]){
    const idx=teamIndex(p,teams);if(idx>=0){rows[idx].points+=pts;if(g.santa)rows[idx].santa+=pts}else unmatched.set(p.id||p.name,p);
    const v=individuals.get(p.id||p.name)||{...p,points:0,santa:0};v.points+=pts;if(g.santa)v.santa+=pts;individuals.set(p.id||p.name,v)
   }
  }
 }
 return {rows,individuals:[...individuals.values()],review,unmatched:[...unmatched.values()]};
}
const api={participant,same,pairKey,teamIndex,rosterErrors,normalizedMatch,sectionMatches,scoreMatch,orient,ingest,drawMatches,resolveCourt,totals};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Scoring=api;
})(typeof globalThis!=='undefined'?globalThis:this);
