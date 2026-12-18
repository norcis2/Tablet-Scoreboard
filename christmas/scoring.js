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
function freeze(old,a,b,completed){
 if(old?.manual||old?.conflict)return old;
 if(old?.locked&&!old.review){
  // A later extended score cannot change the first observed 11. An official
  // result below the locked value indicates a correction; require human review.
  if(completed&&(a<old.a||b<old.b||(Math.max(a,b)===11&&(a!==old.a||b!==old.b))))return {...old,review:true,conflict:true};
  return old;
 }
 if(a<11&&b<11)return {a,b,locked:false,...(completed?{review:true}: {})};
 if(a>=11&&b<11||b>=11&&a<11)return {a:Math.min(a,11),b:Math.min(b,11),locked:true};
 // Skipped the instant either side reached 11. Both caps cannot be awarded
 // with certainty; show only a conservative 10:10 until corrected.
 return {a:10,b:10,locked:true,review:true,uncertain:true};
}
function normalizedMatch(m,final){
 if(!m)return null;const base=m.base||m,state=m.state||m,s=state.score||{},id=String(base.matchId??m.matchId??'');if(!/^\d+$/.test(id)||Number(id)<=0)return null;
 const a=participant(base.firstParticipant),b=participant(base.secondParticipant);if(!a.name&&!a.id||!b.name&&!b.id)return null;
 const aw=Number(s.firstParticipantScore)||0,bw=Number(s.secondParticipantScore)||0;
 const winner=typeof m.isFirstParticipantWinner==='boolean'?m.isFirstParticipantWinner:aw!==bw&&Math.max(aw,bw)>=2?aw>bw:null;
 return {id,a,b,aw,bw,winner,final,cancelled:final&&m.cancellationType!=null, games:(s.detailedResult||[]).map(g=>[g.firstParticipantScore,g.secondParticipantScore])}
}
function ingest(db,m,source='live'){
 if(!m||!m.id)return;const id=m.id,a=participant(m.a),b=participant(m.b);let rec=db[id]||{a,b,games:{},complete:false};
 if(same(rec.a,b)&&same(rec.b,a)){m={...m,a:b,b:a,aw:m.bw,bw:m.aw,winner:typeof m.winner==='boolean'?!m.winner:null,games:m.games.map(([x,y])=>[y,x])}}
 else if(!same(rec.a,a)||!same(rec.b,b)){rec.identityConflict=true;db[id]=rec;return}
 // Prefer identified participants, keep display names from the most recent source.
 const pa=participant(m.a),pb=participant(m.b);rec.a={id:rec.a.id||pa.id,name:pa.name||rec.a.name};rec.b={id:rec.b.id||pb.id,name:pb.name||rec.b.name};
 if(rec.complete&&!m.final)return; // late live data must not reopen completed matches
 rec.complete=rec.complete||!!m.final;rec.cancelled=!!m.cancelled;rec.source=source;
 if(m.cancelled){rec.cancelReview=Object.values(rec.games).some(g=>g.a||g.b);db[id]=rec;return}
 delete rec.cancelReview;
 const games=m.games||[];
 for(let i=0;i<Math.min(2,games.length);i++){const [x,y]=games[i];if(validNumber(x)&&validNumber(y)){const a=Number(x),b=Number(y);rec.games[i]=freeze(rec.games[i],a,b,m.final||i<m.aw+m.bw)}}
 // Santa Point: never count Rankedin's third game rallies. Only the winner
 // receives exactly one point, after the official match result.
 if(m.final){
  if(typeof m.winner==='boolean'&&((m.aw===2&&m.bw===1)||(m.aw===1&&m.bw===2))){
   if(!rec.games[2]?.manual)rec.games[2]={a:m.winner?1:0,b:m.winner?0:1,locked:true,santa:true}
  }else if(!rec.games[2]?.manual)delete rec.games[2];
  rec.missing=!(Math.max(m.aw,m.bw)===2&&Math.min(m.aw,m.bw)>=0&&Math.min(m.aw,m.bw)<=1)||![0,1].every(i=>rec.games[i]?.locked);
 }
 db[id]=rec;
}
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
function totals(db,teams){
 const rows=teams.map(t=>({...t,points:0,santa:0})),individuals=new Map();let review=0;const unmatched=new Map();
 for(const [id,m] of Object.entries(db||{})){if(m.identityConflict||m.missing||m.cancelReview)review++;if(m.cancelled&&!m.cancelReview)continue;
  for(const g of Object.values(m.games||{})){if(g.review)review++;for(const [p,pts] of [[m.a,g.a],[m.b,g.b]]){const idx=teamIndex(p,teams);if(idx>=0){rows[idx].points+=pts;if(g.santa)rows[idx].santa+=pts}else unmatched.set(p.id||p.name,p);
   const v=individuals.get(p.id||p.name)||{...p,points:0,santa:0};v.points+=pts;if(g.santa)v.santa+=pts;individuals.set(p.id||p.name,v)}}
 }
 return {rows,individuals:[...individuals.values()],review,unmatched:[...unmatched.values()]};
}
const api={participant,same,teamIndex,rosterErrors,freeze,normalizedMatch,ingest,drawMatches,totals};
if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.Scoring=api;
})(typeof globalThis!=='undefined'?globalThis:this);
