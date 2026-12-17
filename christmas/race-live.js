function deer(t){let fur=['#b77948','#a5683e','#c38a56','#a99a88','#bd673e','#99633f','#d4a478','#87583e','#b18060'][t.i];return `<svg viewBox="0 0 130 76"><g class="body"><ellipse cx="48" cy="45" rx="32" ry="16" fill="${fur}" stroke="#69452f" stroke-width="1.5"/><ellipse cx="48" cy="51" rx="24" ry="8" fill="#f0c99b" opacity=".65"/><path d="M20 39Q5 24 9 44L20 48" fill="#fff0d6"/><path d="M65 47Q73 24 85 23L100 34 79 56Z" fill="${fur}"/><g fill="none" stroke="#67412b" stroke-width="3.5" stroke-linecap="round"><path d="M88 25L81 8 71 3M81 10L88 2M98 24L105 8 115 3M105 10L99 1"/></g><path d="M85 27L72 17Q71 29 84 32M99 24L111 15Q114 25 103 29" fill="${fur}" stroke="#69452f"/><ellipse cx="98" cy="32" rx="19" ry="13" fill="${fur}"/><ellipse cx="111" cy="38" rx="11" ry="7" fill="#eac49c"/><ellipse cx="103" cy="29" rx="4.5" ry="5.5" fill="#fff"/><circle cx="105" cy="30" r="2.7" fill="#201a18"/><circle cx="121" cy="35" r="5" fill="${t.i===0?'#f13246':'#352820'}"/><path d="M110 41q5 3 8-1" fill="none" stroke="#69452f"/><path d="M77 34L88 43" stroke="${t.color}" stroke-width="10"/><path class="scarf" d="M78 38Q62 36 49 29L54 40 48 45Q64 48 82 43" fill="${t.color}"/><circle cx="85" cy="44" r="4" fill="#ffd36d"/></g>${[29,43,65,76].map((x,i)=>`<g class="leg ${i%2?'back':''}"><path d="M${x} 55l${i%2?7:-6} 12 4 5" fill="none" stroke="${fur}" stroke-width="6" stroke-linecap="round"/><path d="M${x+(i%2?11:-2)} 72h5" stroke="#493329" stroke-width="5" stroke-linecap="round"/></g>`).join('')}</svg>`}

async function startRace(){
 const cfg=await get('config.json'),teamData=demo?demoTeams:(await get('teams.json')).teams;
 const teams=teamData.map((t,i)=>({...t,color:/^#[0-9a-f]{6}$/i.test(t.color)?t.color:colors[i%9],i,points:0}));
 const lanes=$('lanes'),rows=$('rows');document.body.style.setProperty('--lanes',Math.max(1,teams.length));
 for(const t of teams){t.lane=document.createElement('div');t.lane.className='lane';t.lane.innerHTML=`<div class="runner" style="--team:${t.color}">${deer(t)}<span class="tag"></span></div>`;lanes.append(t.lane)}
 if(!teams.length)rows.textContent='Komandas vēl nav izveidotas';
 let latest=null,target=demo?110:Number(cfg.raceTargetPoints)||0,leader='',tick=0;
 function render(st){latest=st;const v=metrics(st,teams,cfg);teams.forEach((t,i)=>t.points=v.rows[i].points);const sorted=[...teams].sort((a,b)=>b.points-a.points||a.i-b.i);const hi=sorted[0]?.points||0;
  // Fixed track range; use a fixed proportional scale until tournament end.
  // Max theoretical number of points for a team based on known fixtures:
  // 23 per participant per match (two games and Santa Point).
  const estimated=Math.max(100,Math.ceil((v.total||20)*46/Math.max(1,teams.length)));
  if(!target)target=estimated;
  if(!demo&&v.total&&!targetFromDraw){target=Number(cfg.raceTargetPoints)||estimated;targetFromDraw=true}
  if(!v.ended&&hi>=target)target=Math.ceil(hi*1.12);
  const old=new Map([...rows.children].map(e=>[e.dataset.team,e.getBoundingClientRect().top]));
  const runner=lanes.querySelector('.runner'),margin=(runner?.offsetWidth||80)/2+5,start=margin,end=Math.max(start,lanes.clientWidth-margin),span=end-start;
  // At the finish line, the leading deer's nose is on the line. All
  // positions share exactly the same monotonic mapping, never an offset per team.
  const scale=Math.max(1,v.ended?hi:target);
  let rank=0,last=-1;rows.innerHTML=sorted.map((t,i)=>{if(t.points!==last)rank=i+1;last=t.points;const r=t.lane.querySelector('.runner'),tag=r.querySelector('.tag'),lead=t.points===hi&&hi>0;r.style.right='auto';r.style.left=(start+span*Math.min(1,t.points/scale))+'px';tag.classList.toggle('leader-tag',lead);tag.textContent=rank+'. '+t.name+' · '+t.points+(lead?'':' · −'+(hi-t.points));return `<div class="row" data-team="${t.i}"><span class="rank">${rank}.</span><span><i class="dot" style="background:${t.color}"></i>${esc(t.name)}</span><b>${t.points}</b></div>`}).join('')||'Komandas vēl nav izveidotas';
  for(const e of rows.children){const dy=old.get(e.dataset.team)-e.getBoundingClientRect().top;if(Math.abs(dy)>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)e.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],{duration:700,easing:'ease-in-out'})}
  const leaders=hi?sorted.filter(t=>t.points===hi).map(t=>t.name).join(' / '):'',top=[...v.individuals].sort((a,b)=>b.points-a.points)[0],sp=[...v.individuals].sort((a,b)=>b.santa-a.santa)[0];
  const prefix=v.ended?'UZVARĒTĀJI: ':leaders!==leader?'JAUNAIS LĪDERIS: ':'LĪDERIS: ';leader=leaders;
  $('notice').textContent=(leaders?prefix+leaders:'')+(top?.points?' · Dienas rezultatīvākais spēlētājs: '+top.name:'')+(sp?.santa?' · Santa Point līderis: '+sp.name:'');
  $('clock').textContent=new Date().toLocaleTimeString('lv-LV');
  $('progress').textContent=`${v.done}/${v.total||'—'} spēles`;
  $('status').textContent=statusText(st,v,!!demo);
  document.body.classList.toggle('finished',v.ended);
 }
 let targetFromDraw=false;
 window.addEventListener('resize',()=>{if(latest)render(latest)});
 if(demo){loop(()=>render(demoState(tick++,teams)),5000);return}
 // One active race window is the collector. Display-only mode allows a second
 // window in the same Chrome profile without another network poll.
 if(q.get('view')==='1')monitor(cfg,render);else{render(readState());runCollector(cfg,render)}
}
startRace().catch(e=>$('status').textContent=e.message);
if(!matchMedia('(prefers-reduced-motion: reduce)').matches)for(let i=0;i<55;i++){const e=document.createElement('i');e.style.cssText=`left:${Math.random()*100}%;width:${2+Math.random()*4}px;height:${2+Math.random()*4}px;animation-duration:${7+Math.random()*12}s;animation-delay:-${Math.random()*15}s`;$('snow').append(e)}
