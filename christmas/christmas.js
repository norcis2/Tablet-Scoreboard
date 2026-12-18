'use strict';
let cfg={},teams=[],lastId=null,finalUntil=0,finalMatch=null,prevMode='';const court=q.get('court')||'1';$('court').textContent='COURT '+court;
function teamLabel(t){if(!t)return '';const color=/^#[0-9a-f]{6}$/i.test(t.color||'')?t.color:'#f4d28b';return `🦌 <span class="team-color" style="--team-ink:${color}">${esc(t.name)}</span>`}
function fireworkBurst(){
 if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
 const layer=document.createElement('div');layer.className='winner-fireworks';layer.setAttribute('aria-hidden','true');
 const sparks=(side)=>Array.from({length:10},(_,i)=>{const a=i*Math.PI*2/10,r=i%2?.78:1;return `<i style="--dx:${(Math.cos(a)*r).toFixed(3)};--dy:${(Math.sin(a)*r).toFixed(3)};--spark:${['#ffd774','#f9f0c4','#f3ac4e','#ffb776'][i%4]}"></i>`}).join('');
 layer.innerHTML=`<div class="winner-burst left">${sparks('left')}</div><div class="winner-burst right">${sparks('right')}</div>`;
 document.body.append(layer);setTimeout(()=>layer.remove(),3500);
}
function row(p,points,games,won,serve){const t=teamOf(p,teams),v=person(p)||{},full=pname(v)||'To Be Announced',parts=full.trim().split(/\s+/),family=v.lastName||parts.pop(),given=v.firstName?[v.firstName,v.middleName].filter(Boolean).join(' '):parts.join(' ');return `<div class="player ${serve?'serving':''}"><div class="identity"><div class="team">${teamLabel(t)}</div><div class="name">${given?`<span class="name-line given">${esc(given)}</span>`:''}<span class="name-line family">${esc(family)}</span></div></div><div class="point-block">${esc(points)}</div><div class="games-grid" style="grid-template-columns:repeat(3,minmax(0,1fr))">${Array.from({length:3},(_,i)=>`<div class="game-cell"><div class="game-label">${i===2?'SANTA':'G'+(i+1)}</div><div class="game-number">${esc(games[i]??'–')}</div></div>`).join('')}</div><div class="won-games"><div class="won-label">GAMES</div><div class="won-number">${esc(won)}</div></div></div>`}
function effect(mode){document.body.classList.toggle('santa-mode',mode==='SANTA POINT!');if(mode!==prevMode&&cfg.sound&&q.get('sound')==='1'&&mode==='SANTA POINT!'){try{const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();o.connect(g);g.connect(a.destination);o.frequency.value=660;g.gain.value=.08;o.start();o.stop(a.currentTime+.25);o.onended=()=>a.close()}catch{}}if(mode!==prevMode&&mode==='MATCH WINNER!'){const el=document.createElement('div');el.className='snow';for(let i=0;i<45;i++){let p=document.createElement('i');p.style.cssText=`left:${Math.random()*100}%;background:${colors[i%colors.length]};width:7px;height:12px;animation-duration:${2+Math.random()*3}s`;el.append(p)}document.body.append(el);setTimeout(()=>el.remove(),5000);fireworkBurst()}prevMode=mode;$('mode').textContent=mode}
// The tablet tracks only observed ordinary-game caps, using the same scoring
// engine as the central race. Its separate session cache is never added to
// the team leaderboard (that remains the responsibility of the race collector).
const winnerCache=Object.create(null);
function winnerCacheKey(id){return 'christmas76621:tablet-winner:'+String(id)}
function observeForWinner(m,final){
 try{
  const match=Scoring.normalizedMatch(m,final);if(!match)return null;
  if(!winnerCache[match.id]&&!demo){try{const saved=JSON.parse(sessionStorage.getItem(winnerCacheKey(match.id))||'null');if(saved?.games)winnerCache[match.id]=saved}catch{}}
  Scoring.ingest(winnerCache,match,final?'tablet-final':'tablet-live');const rec=winnerCache[match.id];
  if(!demo&&rec)try{sessionStorage.setItem(winnerCacheKey(match.id),JSON.stringify(rec))}catch{}
  return {match,rec};
 }catch(e){console.warn('Winner points:',e);return null}
}
function confirmedWinnerPoints(result,first){
 if(!result)return null;
 const {match,rec}=result;
 if(!rec?.complete||rec.cancelled||rec.missing||rec.identityConflict||rec.cancelReview||match.winner!==first)return null;
 if(!((match.aw===2&&(match.bw===0||match.bw===1))||(match.bw===2&&(match.aw===0||match.aw===1)))||first!==(match.aw>match.bw))return null;
 const winner=first?match.a:match.b,side=Scoring.same(rec.a,winner)?'a':Scoring.same(rec.b,winner)?'b':null;
 if(!side)return null;
 const expected=match.aw+match.bw===3?3:2;
 const values=[];
 for(let i=0;i<expected;i++){
  const g=rec.games?.[i];
  if(!g||!g.locked||g.review||g.conflict||g.uncertain)return null;
  if(i<2){
   if(!Number.isInteger(g.a)||!Number.isInteger(g.b)||Math.max(g.a,g.b)!==11||Math.min(g.a,g.b)<0||Math.min(g.a,g.b)>10)return null;
  }else if(!g.santa||g[side]!==1||g[side==='a'?'b':'a']!==0)return null;
  values.push(g[side]);
 }
 return values.reduce((a,b)=>a+b,0);
}
function winnerScreen(m,a,z){
 const b=m.base||m,first=typeof m.isFirstParticipantWinner==='boolean'?m.isFirstParticipantWinner:typeof b.isFirstParticipantWinner==='boolean'?b.isFirstParticipantWinner:a===2&&z<a?true:z===2&&a<z?false:null;
 if(first===null||m.cancellationType!=null||b.cancellationType!=null)return false;
 const p=first?b.firstParticipant:b.secondParticipant,name=pname(p);if(!name)return false;
 const t=teamOf(p,teams),points=confirmedWinnerPoints(observeForWinner(m,true),first);
 effect('MATCH WINNER!');
 $('players').innerHTML=`<section class="winner-card"><div class="winner-trophy">🏆</div><div class="winner-name">${esc(name)}</div>${t?`<div class="winner-team">${teamLabel(t)}</div>`:''}${points===null?'<div class="winner-score" style="font-size:clamp(18px,4.5vh,48px)">POINTS TO BE CONFIRMED</div>':`<div class="winner-score">+${points} POINTS</div>`}</section>`;
 return true;
}
let lastRender='';
function draw(d){document.body.classList.remove('winner-mode');let m=d.liveMatch,mode='',next=false;if(m){observeForWinner(m,false);lastId=String(m.base?.matchId??m.matchId);finalMatch=null;finalUntil=0}else{if(lastId&&String(d.previousMatch?.base?.matchId??d.previousMatch?.matchId)===lastId){finalMatch=d.previousMatch;finalUntil=Date.now()+(cfg.finalSeconds||180)*1000;lastId=null}if(demo==='winner'||demo==='final'){finalMatch=d.previousMatch;finalUntil=Date.now()+(cfg.finalSeconds||180)*1000}if(finalMatch&&Date.now()<finalUntil){m=finalMatch;mode='FINAL RESULT'}else{m=d.nextMatch;next=true;mode='NEXT MATCH'}}
 if(!m){effect('COURT AVAILABLE');$('players').innerHTML='<div class="message">Priecīgus Ziemassvētkus!</div>';return}
 const b=m.base||m,s=m.state?.score||m.score||{},g=Array.isArray(s.detailedResult)?s.detailedResult:[],a=Number(s.firstParticipantScore)||0,z=Number(s.secondParticipantScore)||0;
 if(mode==='FINAL RESULT'&&demo!=='final'&&(demo==='winner'||Date.now()<finalUntil-((cfg.finalSeconds||180)-(cfg.winnerSeconds??15))*1000)&&winnerScreen(m,a,z)){document.body.classList.add('winner-mode');return}
 const santa=!mode&&cfg.santaPoint&&a===1&&z===1;
 if(!mode)mode=santa?'SANTA POINT!':`GAME ${currentGame(m)} · BEST OF 3`;
 effect(mode);
 const c=santa?g[2]||{}:(!mode.includes('FINAL')&&g.length<=a+z?{}:g.at(-1)||{}),ga=g.slice(0,2).map(v=>v.firstParticipantScore),gb=g.slice(0,2).map(v=>v.secondParticipantScore);
 if(a===2&&z===1||a===1&&z===2){ga[2]=a===2?1:0;gb[2]=z===2?1:0}else if(santa){ga[2]=0;gb[2]=0}
 const ap=next?'–':mode.includes('FINAL')?'–':santa?0:c.firstParticipantScore??0,bp=next?'–':mode.includes('FINAL')?'–':santa?0:c.secondParticipantScore??0;
 const serve=m.state?.serve?.isFirstParticipantServing;
 $('players').innerHTML=row(b.firstParticipant,ap,ga,next?'–':a,serve===true)+row(b.secondParticipant,bp,gb,next?'–':z,serve===false);
}
(async()=>{try{cfg=await get('config.json');teams=demo?demoTeams:(await get('teams.json')).teams;if(cfg.snow)snow();const host=$('organizers');for(const org of (cfg.organizers||[]).slice(0,3)){const path=typeof org==='string'?org:org.image||org.logo||org.src;if(!path)continue;const img=document.createElement('img');img.className='organizer-logo';img.src=path;img.alt=org.name||'Organizer';img.onerror=()=>img.remove();host.append(img)}
 loop(async()=>{const id=q.get('id')||cfg.courts?.[court];if(!demo&&!id){effect('COURT NOT CONFIGURED');$('players').innerHTML='<div class="message">Set court ID in config.json</div>';return}const d=demo?demoCourt(demo):await get(courtUrl(cfg,id));if(!d||!('liveMatch'in d))throw Error('Unexpected scoreboard');draw(d);$('status').textContent=demo?'DEMO':'Updated '+new Date().toLocaleTimeString()},(cfg.refreshSeconds||5)*1000)}catch(e){$('status').textContent=e.message}})();
