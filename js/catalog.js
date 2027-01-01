(async () => {
 const p=document.body.dataset.page,m=WMK_DATA.manifest,total=m[p+'Parts'],grid=document.getElementById('catalog-grid'),nav=document.getElementById('pagination'),count=document.getElementById('catalog-count');const {el,link,card}=WMK_CARDS;
 const requested=Number(new URLSearchParams(location.search).get('page')||1),page=Math.max(1,Math.min(total,Number.isInteger(requested)?requested:1));
 function pageLink(n,label=String(n)){const a=link(label,`${p}.html?page=${n}`,'page-button');if(n===page)a.setAttribute('aria-current','page');return a;}
 if(total>1){if(page>1)nav.append(pageLink(page-1,'←'));const nums=[...new Set([1,...Array.from({length:5},(_,i)=>page+i-2).filter(n=>n>0&&n<=total),total])].sort((a,b)=>a-b);nums.forEach((n,i)=>{if(i&&n-nums[i-1]>1)nav.append(el('span','muted','…'));nav.append(pageLink(n));});if(page<total)nav.append(pageLink(page+1,'→'));}else nav.append(pageLink(1));
 try{const apps=await WMK_DATA.load(p,page);count.textContent=`${m[p+'Count']??apps.length} · Страница ${page} из ${total}`;grid.replaceChildren(...apps.map(card));if(!apps.length)grid.append(el('p','notice','В этом томе пока нет приложений.'));}catch(e){grid.replaceChildren(el('p','notice','Не удалось загрузить каталог. Обновите страницу.'));}
})();
