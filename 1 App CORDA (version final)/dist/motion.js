// Movimiento de la app: entrada de cada página, números que suben, barras que se llenan y la pelota que sale al confirmar asistencia.
// Todo se apaga si la persona pidió «reducir movimiento» en su dispositivo.
(()=>{
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
  if(reduce)return;
  const app=document.getElementById('app');
  if(!app)return;
  let lastKey='',timer=null;

  // Números que suben de 0 al valor: «79», «7,0 h», «1840 UA».
  function countUp(el){
    const m=el.textContent.trim().match(/^(\d+(?:[.,]\d+)?)(.*)$/s);if(!m)return;
    const sep=/[.,]/.exec(m[1])?.[0]||'',dec=sep?m[1].split(sep)[1].length:0,target=parseFloat(m[1].replace(',','.')),tail=m[2],final=el.textContent;
    if(!Number.isFinite(target)||target===0)return;
    const t0=performance.now(),dur=900;
    const step=now=>{
      const u=Math.min(1,(now-t0)/dur),v=target*(1-Math.pow(1-u,3));
      el.textContent=(dec?v.toFixed(dec).replace('.',sep):Math.round(v))+tail;
      if(u<1&&el.isConnected)requestAnimationFrame(step);else if(el.isConnected)el.textContent=final;
    };
    requestAnimationFrame(step);
  }

  // Cada vez que se cambia de página (no en cada actualización de datos) las tarjetas entran en cascada.
  new MutationObserver(()=>{
    const shell=app.querySelector('.shell');if(!shell)return;
    const key=(app.querySelector('.nav .active')?.dataset.page||'')+'|'+(shell.querySelector('main h1')?.textContent||'');
    if(key===lastKey)return;
    lastKey=key;
    shell.classList.add('motion-enter');
    shell.querySelectorAll('.well-metrics b,[data-count]').forEach(countUp);
    clearTimeout(timer);timer=setTimeout(()=>shell.classList.remove('motion-enter'),1500);
  }).observe(app,{childList:true});

  // Al confirmar asistencia, el botón se encoge hasta ser una pelota de tenis que bota y sale rodando, sutil y sin confeti.
  function ball(el){
    const r=el.getBoundingClientRect(),d=34,cx=r.left+r.width/2,cy=r.top+r.height/2;
    const b=document.createElement('div');b.className='ball-fly';
    b.style.cssText+=`left:${cx-r.width/2}px;top:${cy-r.height/2}px;width:${r.width}px;height:${r.height}px;border-radius:12px`;
    b.innerHTML='<svg viewBox="0 0 34 34" aria-hidden="true"><path d="M5 6c9 4 9 18 0 22M29 6c-9 4-9 18 0 22" fill="none" stroke="#F4EFE3" stroke-width="2" stroke-linecap="round"/></svg>';
    document.body.appendChild(b);
    const dir=innerWidth-cx>260?1:-1,sx=cx-d/2,sy=cy-d/2,out=Math.min(220,Math.abs(innerWidth-cx)-d);
    const k=[
      {left:r.left+'px',top:r.top+'px',width:r.width+'px',height:r.height+'px',borderRadius:'12px',offset:0,opacity:1},
      {left:sx+'px',top:sy+'px',width:d+'px',height:d+'px',borderRadius:'50%',offset:.28,opacity:1},
      {left:sx+'px',top:sy+'px',width:d+'px',height:d+'px',borderRadius:'50%',offset:1,opacity:1}
    ];
    const anim=b.animate(k,{duration:1500,easing:'ease-in-out',fill:'forwards'});
    const svg=b.querySelector('svg');svg.animate([{opacity:0},{opacity:1}],{duration:350,delay:150,fill:'forwards'});
    // El recorrido: sube en arco, rebota una vez en el piso y se desvanece.
    const path=b.animate([
      {transform:'translate(0,0) rotate(0)',opacity:1,offset:.28,easing:'cubic-bezier(.3,.8,.5,1)'},
      {transform:`translate(${dir*out*.45}px,-70px) rotate(${dir*220}deg)`,offset:.55,easing:'cubic-bezier(.5,0,.8,.4)'},
      {transform:`translate(${dir*out*.8}px,22px) rotate(${dir*380}deg)`,offset:.75,easing:'cubic-bezier(.3,.8,.5,1)'},
      {transform:`translate(${dir*out*.92}px,-14px) rotate(${dir*470}deg)`,opacity:1,offset:.88,easing:'ease-in'},
      {transform:`translate(${dir*out}px,6px) rotate(${dir*540}deg)`,opacity:0,offset:1}
    ],{duration:1500,fill:'forwards'});
    anim.finished.then(()=>b.remove()).catch(()=>b.remove());
    setTimeout(()=>b.remove(),2200);
  }
  document.addEventListener('click',e=>{
    const b=e.target.closest?.('[data-confirm-session]');
    if(b&&b.getAttribute('aria-pressed')!=='true')ball(b);
  },true);
})();
