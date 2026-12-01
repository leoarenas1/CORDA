// Pago con tarjeta (Stripe) en la mensualidad del jugador: apagado. Cada academia cobra con su método (transferencia + comprobante).
// Stripe se usa solo en la página web, para que las academias paguen su plan a CORDA. Pon true para volver a mostrar el botón.
const CARD_PAYMENTS=false;
let feeMonth='';
function feeLedger(){
  const group=groupData();
  group.feePlayers??=[];
  const playerId=role==='Coach'&&page==='student-fees'?rosterDetail:state.profile.memberId;
  let ledger=group.feePlayers.find(item=>item.id===playerId);
  if(!ledger){
    ledger={id:playerId,code:'',months:{}};
    group.feePlayers.push(ledger);
    if(!state.legacyFeesImported){
      ledger.months={...state.billingHistory};
      if((state.receipt||state.payment==='Pagado'||state.payment==='En revisión')){
        ledger.months[state.billingMonth||localDay().slice(0,7)]={receipt:state.receipt,payment:state.payment};
      }
      delete state.billingHistory;delete state.receipt;delete state.payment;delete state.billingMonth;
      state.legacyFeesImported=true;
    }
  }
  return ledger;
}
function bankSettings(){
  const group=groupData();
  const known=/mouratoglou/i.test(group.academy)&&/guadalajara|gdl/i.test(group.academy);
  return group.feeBank||{bank:known?'Santander':'',holder:known?'GS SPORTS ACADEMY SA DE CV':'',account:'',clabe:''};
}
// Solo se aceptan enlaces https (el coach pega el link de pago de su academia: Mercado Pago, Stripe, etc.)
function safePayLink(url){
  try{const u=new URL(String(url||'').trim());return u.protocol==='https:'?u.href:''}catch{return ''}
}
function feeStatus(ledger,key){
  return ledger.months[key]?.payment||(ledger.months[key]?.amount||key===localDay().slice(0,7)?'Pendiente':'Sin registro');
}
function feePage(){
  const current=localDay().slice(0,7),ledger=feeLedger(),bank=bankSettings();
  if(!feeMonth)feeMonth=current;
  const year=Number(feeMonth.slice(0,4)),row=ledger.months[feeMonth]||{},status=feeStatus(ledger,feeMonth);
  const months=Array.from({length:12},(_,i)=>{
    const key=year+'-'+String(i+1).padStart(2,'0'),value=feeStatus(ledger,key);
    const mark=value==='Pagado'?'✓':value==='En revisión'?'◷':'';
    return `<button data-fee-month="${key}" aria-pressed="${key===feeMonth}"><span class="fee-dot ${value==='Pagado'?'paid':value==='En revisión'?'review':''}" aria-hidden="true">${mark}</span><span><b>${dateLabel(key+'-01',{month:'long'})}</b><small>${value}</small></span></button>`;
  }).join('');
  return heading('Pagos a la academia','Consulta tu matrícula, adjunta el comprobante y revisa qué meses ya están pagados.')+
    `<section class="card"><div class="row"><h2>Mis pagos de ${year}</h2><div><button class="link" data-fee-year="${year-1}" aria-label="Año anterior">←</button><button class="link" data-fee-year="${year+1}" aria-label="Año siguiente">→</button></div></div><div class="fee-months">${months}</div></section>
    <div class="columns fee-detail"><section class="card"><small class="eyebrow">Mes seleccionado</small><h2>${dateLabel(feeMonth+'-01',{month:'long',year:'numeric'})}</h2><span class="badge">${status==='Pagado'?'✓ ':''}${status}</span><div class="metric">${row.amount?esc(Number(row.amount).toLocaleString('es-MX',{style:'currency',currency:'MXN'})):'Por definir'} <small>MXN</small></div>
    ${row.paidOnline?'<p class="hint">Pagado en línea con tarjeta.</p>':''}
    ${row.receipt?`<p class="hint">Comprobante · ${esc(row.receipt.name)}</p>${row.receipt.path?`<button type="button" class="link" data-receipt="${esc(row.receipt.path)}">Ver comprobante ↗</button>`:`<a href="${esc(row.receipt.data)}" download="${esc(row.receipt.name)}">Descargar comprobante ↗</a>`}`:''}
    ${CARD_PAYMENTS&&role!=='Coach'&&status!=='Pagado'&&row.amount&&typeof cloud!=='undefined'&&cloud?`<div class="pay-card"><button type="button" class="btn lime pay-online pay-pulse" id="fee-card">Pagar con tarjeta · ${esc(Number(row.amount).toLocaleString('es-MX',{style:'currency',currency:'MXN'}))}</button><span class="pay-stripe" title="Pago procesado por Stripe"><svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Zm-1 14-3-3 1.4-1.4L11 13.2l3.6-3.6L16 11l-5 5Z"/></svg><span>Pago seguro con <b>stripe</b></span></span></div><p class="hint">Al terminar, el mes se marca como pagado automáticamente.</p>`:''}
    ${status!=='Pagado'?(role==='Coach'
      ?`<label class="fee-upload">Adjuntar comprobante a este mes<input type="file" id="fee-upload" accept="image/jpeg,image/png,application/pdf"><small>JPG, PNG o PDF · Hasta 1.5 MB</small></label>`
      :`<div class="pay-card"><label class="btn lime pay-online${status==='En revisión'?'':' pay-pulse'}" for="fee-upload">${status==='En revisión'?'Cambiar comprobante':'Pagar y subir comprobante'}</label><input type="file" id="fee-upload" class="vh" accept="image/jpeg,image/png,application/pdf"></div><p class="hint">${status==='En revisión'?'Tu comprobante está en revisión. Tu academia lo confirmará y el mes quedará pagado.':'Haz tu transferencia con tu matrícula como concepto y sube aquí tu comprobante. Tu academia lo revisa y lo confirma.'}</p><p class="hint"><small>JPG, PNG o PDF · Hasta 1.5 MB</small></p>`):''}
    ${role==='Coach'&&row.receipt&&status==='En revisión'?'<button class="btn lime" id="fee-confirm">Confirmar pago recibido</button>':''}</section>
    <section class="card"><div class="row"><h2>Cómo pagar</h2>${role==='Coach'?'<button id="fee-config" class="link">Configurar</button>':''}</div>
    <ol class="fee-steps"><li>Selecciona el mes y revisa el importe indicado por tu academia.</li><li>Transfiere el importe en MXN a la cuenta indicada abajo. En el concepto o referencia escribe <strong>únicamente tu matrícula de 7 caracteres</strong>, incluidos los ceros iniciales. Un concepto distinto puede ocasionar el rechazo del pago.</li><li>Sube el comprobante al mes que pagaste. Cuando administración verifique el ingreso, verás una palomita verde junto a ese mes.</li></ol>${CARD_PAYMENTS?'<p class="hint"><b>¿Pagas con tarjeta?</b> No necesitas subir nada: al terminar el pago, el mes se marca como pagado automáticamente.</p>':''}
    <div class="fee-reference"><small>Tu matrícula personal</small><b>${esc(ledger.code||'Pendiente de asignar')}</b></div>
    ${safePayLink(bank.payLink)?`<a class="btn lime pay-online" href="${esc(safePayLink(bank.payLink))}" target="_blank" rel="noopener noreferrer">Pagar en línea ↗</a><p class="hint">Se abre la página de pago de tu academia. Después de pagar, sube aquí tu comprobante para que tu academia lo confirme.</p>`:''}
    <dl class="bank-info">${[['Banco',bank.bank],['Beneficiario',bank.holder],['Número de cuenta',bank.account],['CLABE',bank.clabe]].map(([k,v])=>`<dt>${k}</dt><dd>${esc(v||'Pendiente de configurar')}</dd>`).join('')}</dl>
    ${!ledger.code||!(bank.account||bank.clabe)?'<p class="hint">Solicita a administración los datos pendientes antes de transferir.</p>':''}</section></div>${playerPrivateCard()}`;
}
function updateFeeRow(ledger,key,patch){
  const previous=ledger.months[key];
  ledger.months[key]={...previous,...patch};
  if(save())return true;
  if(previous)ledger.months[key]=previous;else delete ledger.months[key];
  return false;
}
function bindFees(){
  if(!['payments','student-fees'].includes(page))return;
  const ledger=feeLedger(),key=feeMonth;
  document.querySelectorAll('[data-fee-month]').forEach(b=>b.onclick=()=>{feeMonth=b.dataset.feeMonth;render()});
  document.querySelectorAll('[data-fee-year]').forEach(b=>b.onclick=()=>{feeMonth=b.dataset.feeYear+key.slice(4);render()});
  const upload=$('#fee-upload');
  if(upload)upload.onchange=async()=>{
    const f=upload.files[0];if(!f)return;
    if(f.size>1.5*1024*1024||!['image/jpeg','image/png','application/pdf'].includes(f.type)){toast('Elige un JPG, PNG o PDF menor de 1.5 MB.');upload.value='';return}
    upload.disabled=true;
    try{
      const receipt={name:f.name,data:await readFile(f)};
      if(ledger.months[key]?.payment==='Pagado')return;
      if(updateFeeRow(ledger,key,{payment:'En revisión',receipt})){render();toast('Comprobante recibido para '+dateLabel(key+'-01',{month:'long',year:'numeric'}))}
    }catch{toast('No se pudo leer el comprobante.')}finally{upload.disabled=false}
  };
  const card=$('#fee-card');
  if(card)card.onclick=async()=>{
    card.disabled=true;
    try{
      const {data,error}=await cloud.functions.invoke('crear-pago',{body:{member_id:state.profile.memberId,month:key}});
      if(error||!data?.url){let msg=data?.error;if(!msg&&error?.context?.json){try{const j=await error.context.json();msg=j?.error;if(j?.detalle)msg+=' ('+j.detalle+')'}catch{}}toast(msg||(error?.name==='FunctionsFetchError'?'No se pudo conectar con el servicio de pagos.':'No se pudo abrir el pago. Intenta de nuevo.'));card.disabled=false;return}
      try{sessionStorage.setItem('corda-pay-month',key)}catch{}
      location.href=data.url;
    }catch{toast('No se pudo abrir el pago. Intenta de nuevo.');card.disabled=false}
  };
  if($('#fee-confirm'))$('#fee-confirm').onclick=()=>{
    if(role==='Coach'&&ledger.months[key]?.receipt&&updateFeeRow(ledger,key,{payment:'Pagado'})){render();toast('Pago confirmado')}
  };
  if($('#fee-config'))$('#fee-config').onclick=()=>{
    const bank=bankSettings(),group=groupData();
    const row=ledger.months[key]||{},monthName=dateLabel(key+'-01',{month:'long',year:'numeric'});
    const sec=(title,inner)=>`<section class="full fee-sec"><small class="eyebrow">${title}</small><div class="fee-sec-grid">${inner}</div></section>`;
    const f=(label,name,v,hint)=>`<label>${label}<input name="${name}" type="text" value="${esc(v||'')}" maxlength="180" autocomplete="off">${hint?`<small class="fee-hint">${hint}</small>`:''}</label>`;
    const body=`<div class="full fee-amount"><label for="fee-amt">Importe de ${esc(monthName)}</label><div class="fee-amt-box"><span class="fee-peso" aria-hidden="true">$</span><input id="fee-amt" name="amount" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(row.amount||'')}" maxlength="9"><span class="fee-mxn">MXN</span></div><small>Es lo que verá el jugador y lo que se cobra al pagar con tarjeta.</small></div>`
      +sec('Jugador',f('Matrícula (7 caracteres)','code',ledger.code,'Es el concepto que escribe al transferir.'))
      +sec('Cuenta para transferencias',f('Banco','bank',bank.bank)+f('Beneficiario','holder',bank.holder)+f('Número de cuenta','account',bank.account)+f('CLABE (18 dígitos)','clabe',bank.clabe))
      +sec('Pago en línea (opcional)',f('Link de pago de tu academia (https)','paylink',bank.payLink,'Si lo dejas vacío, solo se muestra el pago con tarjeta de CORDA.').replace('<label>','<label class="full">'));
    modal('Datos de mensualidad',body,data=>{
      const code=data.code.trim(),amount=data.amount.trim(),clabe=data.clabe.trim();
      if(code&&!/^[a-z0-9]{7}$/i.test(code)){toast('La matrícula debe tener siete letras o números.');return false}
      if(amount&&(!/^\d+(\.\d{1,2})?$/.test(amount)||Number(amount)<=0)){toast('Revisa el importe en MXN.');return false}
      if(clabe&&!/^\d{18}$/.test(clabe)){toast('La CLABE debe tener 18 dígitos.');return false}
      const paylink=String(data.paylink||'').trim();
      if(paylink&&!safePayLink(paylink)){toast('El link de pago debe empezar con https://');return false}
      const oldCode=ledger.code,oldBank=group.feeBank;
      ledger.code=code;group.feeBank={bank:data.bank.trim(),holder:data.holder.trim(),account:data.account.trim(),clabe,payLink:safePayLink(paylink)};
      if(!updateFeeRow(ledger,key,{amount})){ledger.code=oldCode;group.feeBank=oldBank;return false}
    });
  };
}

// Al volver de Stripe (?pago=ok): pantalla de «Confirmando…» que pasa sola a «¡Gracias por pagar!» cuando Stripe avisa a CORDA.
function payThanks(key,paid){
  let box=document.getElementById('pay-thanks');
  if(!box){box=document.createElement('div');box.id='pay-thanks';box.className='pay-thanks';box.setAttribute('role','dialog');box.setAttribute('aria-live','polite');document.body.appendChild(box)}
  const mes=dateLabel(key+'-01',{month:'long',year:'numeric'});
  if(!paid){
    box.innerHTML=`<div class="pay-thanks-card"><span class="pay-spin" aria-hidden="true"></span><h2>${coverText('Confirmando tu pago…','Confirming your payment…','Confirmation de votre paiement…')}</h2><p>${coverText('Un momento, estamos registrando tu mensualidad de '+esc(mes)+'.','One moment, we are recording your '+esc(mes)+' fee.','Un instant, nous enregistrons votre mensualité de '+esc(mes)+'.')}</p></div>`;
    return;
  }
  box.innerHTML=`<div class="pay-confetti" aria-hidden="true"></div><div class="pay-thanks-card done"><button type="button" class="pay-check-btn" id="pay-check" aria-label="${coverText('Lanzar más confeti','Throw more confetti','Lancer plus de confettis')}"><svg class="pay-check-svg" viewBox="0 0 52 52" aria-hidden="true"><circle class="pc-ring" cx="26" cy="26" r="24"/><path class="pc-tick" d="M14 27l8 8 16-17" pathLength="1"/></svg></button><h2>${coverText('¡Gracias por pagar este mes!','Thank you for paying this month!','Merci d’avoir payé ce mois-ci !')}</h2><p>${coverText('Tu mensualidad de '+esc(mes)+' quedó <b>pagada</b>. Nos vemos en la cancha.','Your '+esc(mes)+' fee is now <b>paid</b>. See you on the court.','Votre mensualité de '+esc(mes)+' est <b>payée</b>. À bientôt sur le court.')}</p><small class="pay-tap">${coverText('Toca el check para más confeti','Tap the check for more confetti','Touchez la coche pour plus de confettis')}</small><button type="button" class="btn lime" id="pay-thanks-ok">${coverText('Listo','Done','Terminé')}</button></div>`;
  const burst=(x,y,n)=>{
    if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
    const layer=box.querySelector('.pay-confetti');if(!layer)return;
    for(let k=0;k<n;k++){
      const p=document.createElement('i'),a=Math.random()*Math.PI*2,power=140+Math.random()*320,rot=Math.round(Math.random()*720-360);
      p.style.cssText=`left:${x}px;top:${y}px;background:${['#C8F03C','#1E6B4F','#F7F4EC'][k%3]};${k%4===0?'border-radius:50%;width:10px;height:10px':''}`;
      layer.appendChild(p);
      const dx=Math.cos(a)*power,dy=Math.sin(a)*power-120;
      p.animate([{transform:'translate(0,0) rotate(0)',opacity:1},{transform:`translate(${dx*.7}px,${dy*.7}px) rotate(${rot/2}deg)`,opacity:1,offset:.45},{transform:`translate(${dx}px,${dy+420}px) rotate(${rot}deg)`,opacity:0}],{duration:1400+Math.random()*900,easing:'cubic-bezier(.2,.7,.4,1)',fill:'forwards'}).onfinish=()=>p.remove();
    }
  };
  const centre=()=>{const r=box.querySelector('#pay-check').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]};
  setTimeout(()=>{const [x,y]=centre();burst(x,y,70)},450);
  box.querySelector('#pay-check').onclick=()=>{const [x,y]=centre();burst(x,y,45);const b=box.querySelector('#pay-check');b.classList.remove('hop');void b.offsetWidth;b.classList.add('hop')};
  $('#pay-thanks-ok').onclick=()=>box.remove();
}
(function(){
  const result=new URLSearchParams(location.search).get('pago');
  if(!result)return;
  const paySid=new URLSearchParams(location.search).get('sid')||'';
  history.replaceState(null,'',location.pathname);
  let key='';try{key=sessionStorage.getItem('corda-pay-month')||''}catch{}
  if(!/^\d{4}-\d{2}$/.test(key))key=localDay().slice(0,7);
  if(result!=='ok'){setTimeout(()=>toast(coverText('El pago se canceló. No se hizo ningún cargo.','The payment was cancelled. You were not charged.','Le paiement a été annulé. Aucun débit n’a été effectué.')),1800);return}
  const isPaid=()=>{try{return readFeeLedger(state.profile.memberId)?.months?.[key]?.payment==='Pagado'}catch{return false}};
  setTimeout(async()=>{
    payThanks(key,false);
    const finish=()=>{feeMonth=key;try{sessionStorage.removeItem('corda-pay-month')}catch{}if(role!=='Coach')page='payments';render();payThanks(key,true)};
    for(let tries=0;tries<40;tries++){
      if(isPaid()){finish();return}
      // 1) Confirmación directa con Stripe (rápida): la función le pregunta a Stripe y registra el pago.
      if(paySid&&typeof cloud!=='undefined'&&cloud&&tries<4){
        const reply=await cloud.functions.invoke('crear-pago',{body:{session_id:paySid}}).catch(()=>({}));
        if(reply?.data?.paid){
          if(/^\d{4}-\d{2}$/.test(String(reply.data.month||'')))key=reply.data.month;
          try{const l=ensureFeeLedger(state.profile.memberId);l.months[key]={...(l.months[key]||{}),payment:'Pagado',paidOnline:{session:paySid,method:'card',at:new Date().toISOString()}}}catch{}
          finish();return;
        }
      }
      // 2) Respaldo: esperar a que el webhook de Stripe lo registre y descargar los datos.
      if(typeof pullItems==='function')await pullItems().catch(()=>{});
      if(isPaid()){finish();return}
      await new Promise(r=>setTimeout(r,1200));
    }
    const box=document.getElementById('pay-thanks');
    if(box){box.innerHTML=`<div class="pay-thanks-card"><h2>${coverText('Pago recibido','Payment received','Paiement reçu')}</h2><p>${coverText('Stripe aún está confirmando. En unos minutos verás el mes como pagado.','Stripe is still confirming. In a few minutes you will see the month as paid.','Stripe confirme encore. Dans quelques minutes, le mois apparaîtra comme payé.')}</p><button type="button" class="btn lime" id="pay-thanks-ok">${coverText('Entendido','Got it','Compris')}</button></div>`;$('#pay-thanks-ok').onclick=()=>box.remove()}
  },300);
})();
