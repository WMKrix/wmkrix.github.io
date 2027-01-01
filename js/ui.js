(() => {
 const $=id=>document.getElementById(id), root=document.documentElement;
 const store={get(k){try{return localStorage.getItem(k);}catch{return null;}},set(k,v){try{localStorage.setItem(k,v);}catch{}}};
 window.WMK_STORE=store;
 const menu=$('drawer'),toggle=$('menu-toggle'),overlay=$('menu-overlay');
 function openMenu(on){menu.classList.toggle('open',on);menu.inert=!on;overlay.hidden=!on;toggle.setAttribute('aria-expanded',String(on));if(on)$('close-menu').focus();else toggle.focus();}
 toggle.onclick=()=>openMenu(!menu.classList.contains('open'));$('close-menu').onclick=()=>openMenu(false);overlay.onclick=()=>openMenu(false);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.inert)openMenu(false);});
 const page=document.body.dataset.page;for(const a of menu.querySelectorAll('a')){const href=window.WmkrixLinkProtection.getRaw(a);if(href===(page==='home'?'index':page)+'.html')a.setAttribute('aria-current','page');}
 const theme=$('theme'),scale=$('scale'),winter=$('winter'),garland=$('garland');let snowTimer;
 function snow(){if(document.hidden||matchMedia('(prefers-reduced-motion: reduce)').matches)return;const n=document.createElement('span');n.className='snow';n.textContent='❄';n.style.left=Math.random()*100+'vw';n.style.fontSize=8+Math.random()*12+'px';n.style.animationDuration=5+Math.random()*5+'s';n.setAttribute('aria-hidden','true');document.body.append(n);n.addEventListener('animationend',()=>n.remove(),{once:true});setTimeout(()=>n.remove(),12000);}
 for(let i=0;i<12;i++){const b=document.createElement('i');b.className='bulb';b.style.color=['#ff6679','#67cf8b','#ffce68','#70b8ff'][i%4];b.style.animationDelay=-(i%5)*.3+'s';garland.append(b);}
 function paint(){theme.textContent=root.dataset.theme==='light'?'🌙':'☀️';theme.title=theme.getAttribute('aria-label')+(root.dataset.theme==='light'?' на тёмную':' на светлую');scale.querySelector('span').textContent=root.dataset.scale;scale.setAttribute('aria-label','Размер текста '+root.dataset.scale+'%');const on=root.dataset.newYear==='on';winter.setAttribute('aria-pressed',String(on));garland.hidden=!on;clearInterval(snowTimer);document.querySelectorAll('.snow').forEach(n=>n.remove());if(on)snowTimer=setInterval(snow,420);}
 theme.onclick=()=>{root.dataset.theme=root.dataset.theme==='light'?'dark':'light';store.set('wmk-theme',root.dataset.theme);paint();};scale.onclick=()=>{const values=['100','115','130'];root.dataset.scale=values[(values.indexOf(root.dataset.scale)+1)%3];store.set('wmk-scale',root.dataset.scale);paint();};winter.onclick=()=>{root.dataset.newYear=root.dataset.newYear==='on'?'off':'on';store.set('wmk-winter',root.dataset.newYear);paint();};paint();
 const cookie=$('cookie-dialog'),banner=$('cookie-banner');banner.hidden=store.get('wmk-cookie')==='accepted';function accept(){store.set('wmk-cookie','accepted');banner.hidden=true;if(cookie.open)cookie.close();}$('cookie-info').onclick=$('cookie-details').onclick=()=>cookie.showModal();$('cookie-close').onclick=()=>cookie.close();$('cookie-ok').onclick=$('cookie-accept').onclick=accept;
 document.addEventListener('keydown',e=>{if(e.key==='/'&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)&&!document.querySelector('dialog[open]')){e.preventDefault();$('search').focus();}});
})();
