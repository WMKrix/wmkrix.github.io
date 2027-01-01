// Each part is loaded once, only on demand. Failed requests can be retried.
(() => {
  const M=window.WMK_MANIFEST, data=new Map(), indexes=new Map(), pending=new Map();
  const key=(p,n)=>`${p}:${n}`;
  const valid=(p,n)=>['android','windows'].includes(p)&&Number.isInteger(n)&&n>=1&&n<=M[p+'Parts'];
  function register(p,n,rows){if(!valid(p,n)||!Array.isArray(rows))throw Error('Некорректный том');data.set(key(p,n),rows.map(a=>({...a,platform:p,part:n})));}
  function registerIndex(p,n,rows){if(!valid(p,n)||!Array.isArray(rows))throw Error('Некорректный индекс');indexes.set(key(p,n),rows.map(a=>({...a,platform:p,part:n})));}
  function load(p,n,index=false){
    if(!valid(p,n))return Promise.reject(Error('Том не существует'));
    const cache=index?indexes:data,k=key(p,n),id=(index?'i':'d')+k;
    if(cache.has(k))return Promise.resolve(cache.get(k));if(pending.has(id))return pending.get(id);
    const promise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src=`data/${p}${index?'-index':''}-${n}.js`;s.async=true;let timer;const done=()=>{clearTimeout(timer);s.remove();pending.delete(id);cache.has(k)?resolve(cache.get(k)):reject(Error(`Не удалось загрузить ${p}, том ${n}`));};s.onload=done;s.onerror=done;timer=setTimeout(done,15000);document.head.append(s);});pending.set(id,promise);return promise;
  }
  const locations=()=>['android','windows'].flatMap(p=>Array.from({length:M[p+'Parts']},(_,i)=>[p,i+1]));
  async function searchIndex(){const out=[];const loc=locations();for(let i=0;i<loc.length;i+=6){const parts=await Promise.all(loc.slice(i,i+6).map(([p,n])=>load(p,n,true)));out.push(...parts.flat());}return out;}
  async function find(id,p,n){if(valid(p,n)){const a=(await load(p,n)).find(a=>a.id===id);if(a)return a;}const cached=[...data.values()].flat().find(a=>a.id===id);if(cached)return cached;const hit=(await searchIndex()).find(a=>a.id===id);return hit?(await load(hit.platform,hit.part)).find(a=>a.id===id):null;}
  function href(a){return `app.html?${new URLSearchParams({id:a.id,platform:a.platform,part:a.part})}`;}
  window.WMK_DATA={register,registerIndex,load,searchIndex,find,href,manifest:M};
})();
