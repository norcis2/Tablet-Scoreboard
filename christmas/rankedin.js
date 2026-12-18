'use strict';
const $=id=>document.getElementById(id), q=new URLSearchParams(location.search), demo=q.get('demo');
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function get(url,timeout=4500){
 const u=new URL(url,location.href);u.searchParams.set('_',Date.now());
 const c=new AbortController(),t=setTimeout(()=>c.abort(),timeout);
 try{const r=await fetch(u,{signal:c.signal,cache:'no-store'});if(!r.ok)throw Error('HTTP '+r.status);return await r.json()}finally{clearTimeout(t)}
}
const norm=s=>String(s??'').normalize('NFC').trim().toLocaleLowerCase('lv').replace(/\s+/g,' ');
const person=p=>Array.isArray(p)?p[0]:p;
function player(p){p=person(p)||{};const first=p.firstName||p.FirstName||'',last=p.lastName||p.LastName||'';return {id:String(p.id??p.Id??p.playerId??''),name:p.name||p.Name||[first,p.middleName,last].filter(Boolean).join(' '),firstName:first,lastName:last}}
const pname=p=>player(p).name;
function teamOf(p,teams){p=player(p);if(!p.id&&!p.name)return null;const hits=teams.filter(t=>(t.players||[]).some(v=>{
 if(typeof v==='object'&&v.id!=null&&String(v.id)!=='')return p.id&&String(v.id)===p.id;
 const n=typeof v==='string'?v:v.name;return n&&norm(n)===norm(p.name);
 }));return hits.length===1?hits[0]:null}
const names=['Rudolph','Dasher','Comet','Blitzen','Vixen','Cupid','Dancer','Prancer','Donner'];
const colors=['#F05252','#FFDB45','#40D578','#4D9DFF','#BE79EF','#35D7CC','#EAA85D','#A7BCD8','#F18FBB'];
const demoTeams=names.slice(0,6).map((name,i)=>({name,color:colors[i],players:Array.from({length:6},(_,k)=>({id:String(i*6+k+1),name:'Player '+(i*6+k+1)}))}));
function snow(){if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;const el=document.createElement('div');el.className='snow';for(let i=0;i<55;i++){const s=document.createElement('i');s.style.cssText=`left:${Math.random()*100}%;animation-duration:${7+Math.random()*13}s;animation-delay:-${Math.random()*20}s;width:${2+Math.random()*4}px;height:${2+Math.random()*4}px`;el.append(s)}document.body.append(el)}
function loop(fn,ms){let busy=false;async function run(){if(busy)return;busy=true;try{await fn()}catch(e){if($('status'))$('status').textContent='Error: '+e.message;console.error(e)}finally{busy=false}}setInterval(run,ms);document.addEventListener('visibilitychange',()=>{if(!document.hidden)run()});window.addEventListener('focus',run);run();return run}
function courtUrl(cfg,id){return cfg.apiBaseUrl.replace(/\/$/,'')+'/court/'+encodeURIComponent(id)+'/scoreboard'}
function validCourts(cfg){return Object.entries(cfg.courts||{}).filter(([_,id])=>/^\d+$/.test(String(id))&&Number(id)>0)}
function currentGame(m){const s=m?.state?.score||m?.score||{},g=Array.isArray(s.detailedResult)?s.detailedResult:[];const a=Number(s.firstParticipantScore)||0,b=Number(s.secondParticipantScore)||0;return Math.min(3,Math.max(1,g.length,a+b+1))}
function demoCourt(mode){const team=Math.max(0,Math.min(5,(Number.parseInt(q.get('team'),10)||1)-1)),firstId=team*6+1,secondId=((team+1)%6)*6+1;const base={matchId:1001,firstParticipant:[{id:firstId,firstName:'Agnese Anna',lastName:'Balčuna'}],secondParticipant:[{id:secondId,firstName:'Mārtiņš',lastName:'Bērziņš'}]},game=(a,b,i)=>({index:i,firstParticipantScore:a,secondParticipantScore:b}),first=game(11,7,1),second=game(8,11,2),details={courtName:'CT1',eventState:'Active'};if(mode==='next')return {details,liveMatch:null,previousMatch:null,nextMatch:{...base,startTime:'2026-12-19T14:00:00'}};if(mode==='available')return {details,liveMatch:null,nextMatch:null};if(mode==='winner'||mode==='final')return {details,liveMatch:null,nextMatch:null,previousMatch:{...base,isFirstParticipantWinner:true,score:{firstParticipantScore:2,secondParticipantScore:1,detailedResult:[first,second,game(1,0,3)]}}};const santa=mode==='santa';return {details,previousMatch:null,nextMatch:null,liveMatch:{base,state:{serve:{isFirstParticipantServing:true},score:{firstParticipantScore:1,secondParticipantScore:santa?1:0,detailedResult:santa?[first,second,game(0,0,3)]:[first,game(6,4,2)]}}}}}
