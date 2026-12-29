(()=>{'use strict';
const gifts=(window.WTG_GIFTS||[]).filter(x=>x.actual), byId=new Map(gifts.map(p=>[p.id,p])), $=id=>document.getElementById(id), money=n=>'₹'+n.toLocaleString('en-IN');
const shortKey='wtg-cart', cartKey='wtg-final-cart';
const read=k=>{try{const raw=JSON.parse(localStorage.getItem(k)||'{}')||{};return Object.fromEntries(gifts.filter(p=>Number.isInteger(raw[p.id])&&raw[p.id]>0).map(p=>[p.id,Math.min(raw[p.id],p.digital?1:20)]))}catch{return {}}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let saved=read(shortKey),cart=read(cartKey),cfg=null,toastTimer;
const count=b=>Object.values(b).reduce((a,n)=>a+n,0);
const track=(name,p,n=1)=>window.WTG_ANALYTICS?.(name,{currency:'INR',value:p.price*n,items:[{item_id:p.id,item_name:p.name,price:p.price,quantity:n}]});
function note(s){const el=$('toast');if(!el)return;el.textContent=s;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3500)}
function sync(){
 document.querySelectorAll('[data-short-count]').forEach(n=>n.textContent=count(saved));document.querySelectorAll('[data-cart-count]').forEach(n=>n.textContent=count(cart));
 for(const b of document.querySelectorAll('[data-save]')){const p=byId.get(b.dataset.save);if(!p)continue;const yes=!!saved[p.id];b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',(yes?'Remove ':'Save ')+p.name);b.textContent=yes?'♥':'♡'}
 const enabled=!!cfg?.enabled;
 for(const el of document.querySelectorAll('[data-buy]')){const id=el.dataset.buy,ready=enabled&&cfg.products.includes(id);el.disabled=!ready;el.textContent=ready?'Add to Cart':(enabled?'Unavailable':'Preview only')}
 for(const el of document.querySelectorAll('[data-stock]')){const ready=enabled&&cfg.products.includes(el.dataset.stock);el.textContent=ready?'Available':enabled?'Unavailable':'Preview only';el.classList.toggle('available',ready)}
 if($('storeStatus'))$('storeStatus').textContent=enabled?'Explore our collection · availability confirmed at checkout':'New Year Super Launch · 1 January 2027 · Online purchases paused';
}
document.addEventListener('click',e=>{
 const s=e.target.closest('[data-save]');if(s){const p=byId.get(s.dataset.save);if(!p)return;if(saved[p.id]){delete saved[p.id];note('Removed from your wishlist.')}else{saved[p.id]=1;note('Saved to your wishlist.');track('add_to_wishlist',p)}if(!write(shortKey,saved))note('Your browser could not save the wishlist.');sync();return}
 const b=e.target.closest('[data-buy]');if(b&&!b.disabled){const p=byId.get(b.dataset.buy);if(!p||!cfg?.products?.includes(p.id))return;const limit=p.digital?1:20;if((cart[p.id]||0)>=limit){note('Maximum quantity selected.');return}cart[p.id]=(cart[p.id]||0)+1;if(write(cartKey,cart)){note(p.name+' added to your cart.');track('add_to_cart',p)}else note('Your browser could not save the cart.');sync()}
});
const menu=$('menuToggle');menu?.addEventListener('click',()=>{let open=$('navLinks').classList.toggle('open');menu.setAttribute('aria-expanded',String(open))});$('navLinks')?.addEventListener('click',()=>{$('navLinks').classList.remove('open');menu?.setAttribute('aria-expanded','false')});
const fields=['search','recipient','occasion','budget','category'];function filter(){const vals=Object.fromEntries(fields.map(k=>[k,$(k)?.value||'']));let shown=0;for(const card of document.querySelectorAll('.product[data-product]')){const p=byId.get(card.dataset.product);let ok=!!p;if(p){if(vals.search)ok&&=(p.name+' '+p.desc+' '+p.category).toLowerCase().includes(vals.search.toLowerCase().trim());if(vals.recipient)ok&&=p.rec.includes(vals.recipient);if(vals.occasion)ok&&=p.occ.includes(vals.occasion);if(vals.category)ok&&=p.category===vals.category;const n=p.price;if(vals.budget)ok&&=vals.budget==='low'?n<200:vals.budget==='mid'?n>=200&&n<=499:vals.budget==='high'?n>=500&&n<=999:n>=1000}card.hidden=!ok;if(ok)shown++}
 if($('resultCount'))$('resultCount').textContent=shown+' gift'+(shown===1?'':'s');if($('noResults'))$('noResults').hidden=shown!==0;document.querySelectorAll('[data-category]').forEach(b=>b.classList.toggle('active',!!vals.category&&vals.category===b.dataset.category))}
 for(const k of fields)$(k)?.addEventListener(k==='search'?'input':'change',filter);$('clearFilters')?.addEventListener('click',()=>{for(const k of fields)if($(k))$(k).value='';filter()});
 document.querySelectorAll('[data-category]').forEach(b=>b.addEventListener('click',()=>{if($('category')){$('category').value=b.dataset.category;filter();$('gift-finder').scrollIntoView({behavior:'smooth'})}}));
 for(const f of document.querySelectorAll('[data-email-form]'))f.addEventListener('submit',e=>{e.preventDefault();if(!f.reportValidity())return;const data=new FormData(f);const msg=[];for(const [k,v] of data){if(k!=='Consent')msg.push(k+': '+v)}const url='mailto:'+f.dataset.emailForm+'?subject='+encodeURIComponent(f.dataset.subject)+'&body='+encodeURIComponent(msg.join('\n'));location.href=url;const status=f.querySelector('[role=status]');if(status)status.textContent='Your email draft is ready in your email app. Please send it there.'});
 const id=document.body.dataset.detail;if(id&&byId.has(id))track('view_item',byId.get(id));
 sync();filter();
 // Unavailable or unverified backends fail closed. GitHub Pages is preview-only.
 if(!location.hostname.endsWith('.github.io')&&window.WTG_LIVE_PAYMENT_API){const timer=AbortSignal.timeout?.(5000);fetch(window.WTG_LIVE_PAYMENT_API+'/config',{cache:'no-store',...(timer?{signal:timer}:{})}).then(r=>r.ok?r.json():null).then(d=>{if(d?.enabled===true&&Array.isArray(d.products)&&d.products.every(id=>byId.has(id)))cfg=d;sync()}).catch(()=>{})}
 window.addEventListener('pageshow',()=>{saved=read(shortKey);cart=read(cartKey);sync()});
})();
