(async()=>{try{
 const cfg=await get('config.json'),teams=demo?demoTeams:(await get('teams.json')).teams;let tick=0;configureCounter(cfg);
 if(cfg.snow)snow();
 function render(st){const v=metrics(st,teams,cfg),sorted=[...v.rows].sort((a,b)=>b.points-a.points),old=new Map([...$('rows').children].map(el=>[el.dataset.team,el.getBoundingClientRect().top]));let rank=0,last=-1;
 $('rows').innerHTML=sorted.map((t,i)=>{if(t.points!==last)rank=i+1;last=t.points;return `<div class="teamrow" data-team="${esc(t.name)}"><span>${rank}. ${esc(t.name)}</span><b>${t.points}</b></div>`}).join('')||'Komandas vēl nav izveidotas';
 for(const el of $('rows').children){const dy=old.get(el.dataset.team)-el.getBoundingClientRect().top;if(Math.abs(dy)>1&&!matchMedia('(prefers-reduced-motion: reduce)').matches)el.animate([{transform:`translateY(${dy}px)`},{transform:'translateY(0)'}],{duration:700,easing:'ease-in-out'})}
 const hi=sorted[0]?.points||0,leaders=hi?sorted.filter(x=>x.points===hi).map(x=>x.name).join(' / '):'',top=[...v.individuals].sort((a,b)=>b.points-a.points)[0],sp=[...v.individuals].sort((a,b)=>b.santa-a.santa)[0];
 $('awards').textContent=(leaders?(v.ended?'UZVARĒTĀJI: ':'LĪDERIS: ')+leaders:'')+(top?.points?' · Dienas rezultatīvākais spēlētājs: '+top.name:'')+(sp?.santa?' · Santa Point līderis: '+sp.name:'');
 $('progress').textContent=v.done+'/'+(v.total||'—')+' spēles';$('status').textContent=statusText(st,v,!!demo)}
 if(demo)loop(()=>render(demoState(tick++,teams)),5000);else monitor(cfg,render);
 }catch(e){$('status').textContent=e.message}})();
