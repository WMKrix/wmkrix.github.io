/* UI-level link protection; not encryption or access control. Keep native keyboard activation. */
(() => {
  const raw=new WeakMap();
  function usable(value){try{if(!value||value.startsWith('#'))return null;const u=new URL(value,document.baseURI);return ['http:','https:'].includes(u.protocol)?u.href:null;}catch{return null;}}
  function getRaw(a){return raw.get(a)||a?.getAttribute('href')||null;}
  function getURL(a){return usable(getRaw(a));}
  function protect(a){if(a.hasAttribute('data-wmkrix-link-ignore')||!a.hasAttribute('href')||!usable(a.getAttribute('href')))return;raw.set(a,a.getAttribute('href'));a.removeAttribute('href');a.classList.add('wmkrix-protected-link');if(!a.hasAttribute('role'))a.setAttribute('role','link');a.tabIndex=0;a.draggable=false;}
  function scan(node=document){if(node.matches?.('a'))protect(node);node.querySelectorAll?.('a[href]').forEach(protect);}
  function activate(a,e={}){const url=getURL(a);if(!url)return;const link=document.createElement('a');link.href=url;link.setAttribute('data-wmkrix-link-ignore','');for(const name of ['download','target','rel','referrerpolicy'])if(a.hasAttribute(name))link.setAttribute(name,a.getAttribute(name));if(e.ctrlKey||e.metaKey||e.shiftKey||e.button===1)link.target='_blank';if(link.target==='_blank')link.rel='noopener noreferrer';link.hidden=true;document.body.append(link);link.click();link.remove();}
  function from(e){return e.target.closest?.('.wmkrix-protected-link');}
  document.addEventListener('click',e=>{const a=from(e);if(a&&!e.defaultPrevented){e.preventDefault();activate(a,e);}});
  document.addEventListener('auxclick',e=>{const a=from(e);if(a&&e.button===1){e.preventDefault();activate(a,e);}});
  document.addEventListener('keydown',e=>{const a=from(e);if(a&&e.key==='Enter'&&!e.defaultPrevented){e.preventDefault();activate(a,e);}});
  for(const event of ['contextmenu','dragstart'])document.addEventListener(event,e=>{if(from(e))e.preventDefault();});
  scan();new MutationObserver(records=>{for(const r of records)if(r.type==='attributes')protect(r.target);else for(const n of r.addedNodes)scan(n);}).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['href']});
  window.WmkrixLinkProtection={getRaw,getURL,protect,scan,activate};
})();
