(() => {
 const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
 const platform=a=>a.platform==='android'?'Android':'Windows';
 function icon(a){const img=el('img','app-icon');img.alt=`Иконка ${a.name}`;img.width=72;img.height=72;img.loading='lazy';img.decoding='async';img.onerror=()=>{img.onerror=null;img.src='image/placeholder.svg';};img.src='image/'+(a.icon||a.id+'.webp');return img;}
 function badge(text,cls=''){return el('span','badge '+cls,text);}
 function link(text,url,cls){const a=el('a',cls,text);a.href=url;return a;}
 function card(a){const n=el('article','app-card'),top=el('div','card-top'),imgLink=link('',WMK_DATA.href(a));imgLink.append(icon(a));top.append(imgLink,WMK_FAVORITES.flag(a));const title=link(a.name,WMK_DATA.href(a),'card-title');const meta=el('div','card-meta');meta.append(badge(platform(a),a.platform),badge(a.version||'Версия не указана'));n.append(top,title,meta,el('p','card-summary',a.description),link('Подробнее →',WMK_DATA.href(a),'card-open'));return n;}
 function dl(a,backup=false){const url=backup?a.backup:a.download,label=backup?(a.backupLabel||'Резервная загрузка'):'Скачать',cls='button '+(backup?'secondary':'primary');if(!backup&&a.parts?.length){const b=el('button',cls,label+' · '+a.parts.length+' тома');b.type='button';b.onclick=()=>WMK_FAVORITES.parts(a);return b;}if(url){const n=link(label,url,cls);return n;}const b=el('button',cls,label);b.type='button';b.disabled=true;b.title='Ссылка отсутствует в исходном каталоге';return b;}
 window.WMK_CARDS={el,icon,badge,link,card,dl,platform};
})();
