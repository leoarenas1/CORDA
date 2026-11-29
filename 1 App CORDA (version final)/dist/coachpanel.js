// CORDA · Panel del coach: notas de hoy, mensualidades por cobrar y quién necesita atención.
function coachAttention(members,limit=5){
  const today=localDay(),cur=today.slice(0,7),prev=shiftMonthKey(cur,-1),day=Number(today.slice(8,10)),out=[];
  for(const m of members){
    const reasons=[];let sev=0;
    const st=typeof playerStatus==='function'?playerStatus(m.id):{level:'none'};
    if(st.level==='red'){reasons.push(st.reason);sev+=3}else if(st.level==='yellow'){reasons.push(st.reason);sev+=1}
    const recent=Object.entries(peekCheckins(m.id).coach||{}).filter(([d])=>d>=dateAfter(today,-21)&&d<=today).sort(([a],[b])=>b.localeCompare(a)).slice(0,3);
    const missed=recent.filter(([,x])=>x.attended===false).length;
    if(recent.length>=2&&missed>=2){reasons.push('Faltó a '+missed+' de sus últimos '+recent.length+' entrenamientos');sev+=3}
    for(const key of [prev,cur]){
      const r=collectRow(m,key);
      if(r.status==='Pendiente'&&r.amount&&(key===prev||day>=10)){reasons.push('Mensualidad de '+dateLabel(key+'-01',{month:'long'})+' pendiente');sev+=1;break}
    }
    if(reasons.length)out.push({m,reasons,sev});
  }
  return out.sort((a,b)=>b.sev-a.sev||a.m.name.localeCompare(b.m.name)).slice(0,limit);
}
function coachTodayCards(){
  const members=academyPlayers(actor().academy),today=localDay(),cur=today.slice(0,7);
  if(!members.length)return typeof testToolsCard==='function'?testToolsCard():'';
  const doneN=members.filter(m=>quickDone(m.id,today)).length,pct=Math.round(doneN/members.length*100);
  const rows=members.map(m=>collectRow(m,cur));
  const pend=rows.filter(r=>r.status==='Pendiente'),rev=rows.filter(r=>r.status==='En revisión');
  const owe=pend.reduce((t,r)=>t+r.amount,0);
  const clear=!pend.length&&!rev.length;
  const paidN=rows.filter(r=>r.status==='Pagado').length,tot=Math.max(1,paidN+rev.length+pend.length);
  const seg=[['ok',paidN,'pagaron'],['rev',rev.length,'por confirmar'],['due',pend.length,'pendientes']].filter(s=>s[1]);
  const money=`<button type="button" class="card money-card" id="home-collect" aria-label="Mensualidades de ${esc(dateLabel(cur+'-01',{month:'long'}))}: ${clear?'todos al corriente':'ver y recordar'}"><div class="money-top"><small class="eyebrow">Mensualidades · ${esc(dateLabel(cur+'-01',{month:'long'}))}</small><span class="money-go" aria-hidden="true">${clear?'Ver pagos':'Ver y recordar'} →</span></div><div class="money-num">${clear?'<b>✓</b><span>Todos al corriente</span>':`<b>${owe?mxn(owe).replace('.00',''):pend.length}</b><span>${owe?'por cobrar':'pendientes'}</span>`}</div><span class="money-bar" aria-hidden="true">${seg.map(s=>`<i class="is-${s[0]}" style="flex:${s[1]}"></i>`).join('')}</span><span class="money-legend">${seg.map(s=>`<span class="is-${s[0]}"><i></i>${s[1]} ${s[2]}</span>`).join('')}</span></button>`;
  const attn=coachAttention(members);
  const chip=t=>{let m;if(m=t.match(/^Faltó a (\d+) de sus últimos (\d+)/))return ['miss','Faltó '+m[1]+' de '+m[2]];if(m=t.match(/^Mensualidad de (\w+)/))return ['pay','Pago · '+m[1]];return ['other',t]};
  const attnCard=attn.length?`<section class="card attn-card"><div class="attn-head"><div><small class="eyebrow">Necesitan tu atención</small><h2>${attn.length} ${attn.length===1?'jugador':'jugadores'}</h2></div><span class="attn-stack" aria-hidden="true">${attn.slice(0,4).map(a=>avatar(a.m)).join('')}</span></div><ul class="attn-list">${attn.map(a=>`<li><button type="button" class="attn-row" data-attn="${esc(a.m.id)}"><span class="attn-who">${avatar(a.m)}<span><b>${esc(a.m.name)}</b><span class="attn-chips">${a.reasons.map(r=>{const [k,t]=chip(r);return `<span class="attn-chip is-${k}">${esc(t)}</span>`}).join('')}</span></span></span><span class="attn-go" aria-hidden="true">→</span></button></li>`).join('')}</ul></section>`:'';
  const ownerCta=(typeof OWN!=='undefined'&&OWN.owner)?`<section class="card own-cta own-photo"><div><small class="eyebrow">Dueño</small><h2>Resumen de toda la academia</h2><p class="hint">Cobranza, asistencia, jugadores en riesgo y uso de la app por coach.</p></div><button class="btn lime" id="home-owner">Abrir vista del dueño</button></section>`:'';
  return `${typeof testToolsCard==='function'?testToolsCard():''}${ownerCta}${typeof coachStreakCard==='function'?coachStreakCard(members):''}<div class="today-grid is-one">${money}</div>${attnCard}`;
}
function bindCoachPanel(){
  if(role!=='Coach')return;
  if($('#home-quick'))$('#home-quick').onclick=()=>quickNote();
  if($('#home-collect'))$('#home-collect').onclick=()=>{payTab='mensualidades';page='private-payments';render();window.scrollTo(0,0)};
  document.querySelectorAll('[data-attn]').forEach(b=>b.onclick=()=>{rosterDetail=b.dataset.attn;page='goals';render();window.scrollTo(0,0)});
}
