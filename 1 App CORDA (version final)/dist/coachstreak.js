// CORDA · Racha de seguimiento del coach y anillo de «jugadores al día».
// Un día cuenta cuando el coach pasó lista y dejó una nota a al menos un jugador (la nota rápida).
// Los días sin sesión no rompen la racha; un día con sesión y sin nota, sí.
function coachName(){return String(actor()?.name||'Coach').trim()}
function coachNotedOn(day,name=coachName()){
  const members=academyPlayers(actor()?.academy);
  return members.some(m=>{const r=state.checkins?.[m.id]?.coach?.[day];return r&&r.attended===true&&r.by===name});
}
function coachStreak(){
  const today=localDay(),name=coachName();
  const ok=d=>coachNotedOn(d,name),doneToday=ok(today);
  let cur=0,skipped=0;
  for(let i=doneToday?0:1;i<400;i++){
    const d=dateAfter(today,-i);
    if(ok(d)){cur++;skipped=0}
    else if(sessionsFor(d).length){break}
    else if(++skipped>10){break}
  }
  let best=0,run=0;
  for(let i=120;i>=0;i--){const d=dateAfter(today,-i);if(ok(d)){run++;best=Math.max(best,run)}else if(sessionsFor(d).length){run=0}}
  const week=Array.from({length:7},(_,k)=>{const d=dateAfter(today,k-6);return {d,ok:ok(d),today:k===6,label:new Date(d+'T12:00:00').toLocaleDateString('es-MX',{weekday:'narrow'})}});
  return {cur,best:Math.max(best,cur),doneToday,week};
}
// Jugadores con nota o falta registrada por el coach en los últimos 7 días.
function coachUpToDate(members){
  const today=localDay(),days=Array.from({length:7},(_,i)=>dateAfter(today,-i));
  const inWeek=id=>days.some(d=>quickDone(id,d));
  return {done:members.filter(m=>inWeek(m.id)),late:members.filter(m=>!inWeek(m.id))};
}
function coachStreakBadge(){
  if(role!=='Coach'||entry!=='app'||!actor()?.academy)return '';
  const st=coachStreak(),label=st.cur===1?'día seguido':'días seguidos';
  return `<span class="streak-badge${st.cur?' is-lit':''}${st.doneToday?' is-done':''}" title="Racha de seguimiento: ${st.cur} ${label}" role="img" aria-label="Racha de seguimiento: ${st.cur} ${label}">${FLAME_SVG}<b>${st.cur}</b></span>`;
}
function coachStreakCard(members){
  if(!members.length)return '';
  const st=coachStreak(),{done,late}=coachUpToDate(members),pct=Math.round(done.length/members.length*100);
  const label=st.cur===1?'día seguido':'días seguidos';
  const week=st.week.map(w=>`<span class="cs-day${w.ok?' is-ok':''}${w.today?' is-today':''}" title="${esc(dateLabel(w.d,{weekday:'long',day:'numeric',month:'long'}))}"><i></i><small>${w.label}</small></span>`).join('');
  const msg=late.length?`Falta dar seguimiento a ${late.slice(0,2).map(m=>esc(String(m.name).split(' ')[0])).join(' y ')}${late.length>2?' y '+(late.length-2)+' más':''}.`:'Todos tus jugadores están al día. Buen trabajo.';
  const hint=st.doneToday?'Hoy ya sumaste tu día.':st.cur?'Deja una nota hoy para no perder tu racha.':'Deja una nota hoy para empezar tu racha.';
  return `<section class="card coach-streak"><div class="cs-ring"><div class="well-ring is-${pct>=80?'ok':pct>=40?'mid':'low'}" style="--score:${pct}"><svg viewBox="0 0 100 100" aria-hidden="true"><circle class="ring-bg" cx="50" cy="50" r="44"/><circle class="ring-fg" cx="50" cy="50" r="44" pathLength="100"/></svg><div class="cs-ring-text"><b>${done.length}</b><small>de ${members.length}</small></div></div></div>
    <div class="cs-body"><small class="eyebrow">Jugadores al día · últimos 7 días</small><h2>${esc(msg)}</h2>
    <div class="cs-streak"><span class="cs-flame${st.cur?' is-lit':''}">${FLAME_SVG}</span><b>${st.cur}</b><span>${label}${st.best>st.cur?` · tu récord: ${st.best}`:''}</span></div>
    <div class="cs-week" aria-hidden="true">${week}</div><p class="hint">${hint}</p></div>
    <button class="btn lime cs-cta" id="home-catchup">${late.length?'Ponerme al día':'Repasar notas'}</button></section>`;
}
function coachStreakBind(){
  const b=document.getElementById('home-catchup');
  if(b)b.onclick=()=>{const m=quickPending(localDay())[0]||coachUpToDate(academyPlayers(actor().academy)).late[0];quickNote(m?.id)};
}
function coachCelebrate(){
  const st=coachStreak();if(!st.cur||typeof showStreakCelebration!=='function')return;
  showStreakCelebration(null,{st,phrases:['¡Empezó tu racha de seguimiento!','Cada nota cuenta para tu jugador.','Tus jugadores lo notan.','Constancia: así se forma un campeón.','Seguimiento de verdad, día tras día.']});
}
// Si la nota de hoy fue la primera, la celebración sale cuando se cierra la nota rápida.
function coachStreakWatch(wasDone){
  if(!wasDone&&coachStreak().doneToday)window.__coachCele=true;
}
document.getElementById('modal')?.addEventListener('close',()=>{
  if(!window.__coachCele)return;
  window.__coachCele=false;setTimeout(coachCelebrate,300);
});
