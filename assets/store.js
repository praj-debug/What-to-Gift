(()=>{'use strict';
const gifts=(window.WTG_GIFTS||[]).filter(x=>x.actual), byId=new Map(gifts.map(p=>[p.id,p])), $=id=>document.getElementById(id), money=n=>'₹'+n.toLocaleString('en-IN');
const shortKey='wtg-cart', cartKey='wtg-final-cart';
const read=k=>{try{const raw=JSON.parse(localStorage.getItem(k)||'{}')||{};return Object.fromEntries(gifts.filter(p=>Number.isInteger(raw[p.id])&&raw[p.id]>0).map(p=>[p.id,Math.min(raw[p.id],p.digital?1:10)]))}catch{return {}}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let saved=read(shortKey),cart=read(cartKey),cfg=null,toastTimer;const qty=Object.create(null);const maxFor=p=>p.digital?1:Math.min(10,Number.isSafeInteger(cfg?.remaining?.[p.id])?cfg.remaining[p.id]:10);
const count=b=>Object.values(b).reduce((a,n)=>a+n,0);
const track=(name,p,n=1)=>window.WTG_ANALYTICS?.(name,{currency:'INR',value:p.price*n,items:[{item_id:p.id,item_name:p.name,price:p.price,quantity:n}]});
function note(s){const el=$('toast');if(!el)return;el.textContent=s;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3500)}
function sync(){
 document.querySelectorAll('[data-short-count]').forEach(n=>n.textContent=count(saved));document.querySelectorAll('[data-cart-count]').forEach(n=>n.textContent=count(cart));
 for(const b of document.querySelectorAll('[data-save]')){const p=byId.get(b.dataset.save);if(!p)continue;const yes=!!saved[p.id];b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',(yes?'Remove ':'Save ')+p.name);b.textContent=yes?'♥':'♡'}
 const enabled=!!cfg?.enabled;
 const offer=cfg?.calendarOffer;
 for(const n of document.querySelectorAll('[data-calendar-price]')){
  if(offer&&offer.paid>=offer.limit){n.textContent='₹299';}
  else if(offer&&offer.available===0){n.textContent='₹299';}
  else if(offer&&offer.available>0){const d=document.createElement('del'),b=document.createElement('strong');d.textContent=money(offer.regularPrice/100);b.textContent=money(offer.offerPrice/100);n.replaceChildren(d,document.createTextNode(' '),b);}
  else if(cfg?.prices?.calendar){n.textContent=money(cfg.prices.calendar/100);}
 }
 for(const n of document.querySelectorAll('[data-calendar-offer]')){
  n.textContent=offer?offer.paid>=offer.limit?'New Year offer has ended.':offer.available===0?'Offer slots temporarily held; check back soon.':'New Year offer: ₹149 for one calendar per order for the first 5 paid orders. Additional calendars ₹299.':cfg?.prices?.calendar?'':'New Year offer planned: one calendar per order for the first 5 paid orders.';n.hidden=!n.textContent;
 }

 for(const box of document.querySelectorAll('[data-qty-picker]')){const id=box.dataset.qtyPicker,p=byId.get(id);if(!p)continue;const ready=enabled&&cfg.products.includes(id),max=Math.max(0,maxFor(p)-(cart[id]||0)),n=qty[id]=Math.min(Math.max(1,qty[id]||1),Math.max(1,max));box.querySelector('output').textContent=n;box.querySelector('[data-qty-step="-1"]').disabled=!ready||n<=1;box.querySelector('[data-qty-step="1"]').disabled=!ready||n>=max;box.setAttribute('aria-disabled',String(!ready))}
 for(const el of document.querySelectorAll('[data-buy]')){const id=el.dataset.buy,ready=enabled&&cfg.products.includes(id);const p=byId.get(id),room=p?maxFor(p)-(cart[id]||0):0;el.disabled=!ready||room<=0;el.textContent=ready&&room<=0?'In your cart':'Add to Cart';const n=document.querySelector('[data-buy-note="'+id+'"]');if(n){n.hidden=ready;n.textContent=id==='calendar'&&offer&&offer.paid<offer.limit&&offer.available===0?'New Year offer temporarily held':enabled?'Currently unavailable':'Checkout not yet open'}}
 for(const el of document.querySelectorAll('[data-stock]')){const ready=enabled&&cfg.products.includes(el.dataset.stock);el.textContent=ready?'Pre-order':el.dataset.stock==='calendar'&&offer&&offer.paid<offer.limit&&offer.available===0?'Offer on hold':enabled?'Currently unavailable':'Pre-order';el.classList.toggle('available',ready)}
 if($('storeStatus'))$('storeStatus').textContent=enabled?'Pre-orders open · physical dispatch starts 1 January 2027':'Pre-order updates · Checkout not yet open';
}
document.addEventListener('click',e=>{
 const s=e.target.closest('[data-save]');if(s){const p=byId.get(s.dataset.save);if(!p)return;if(saved[p.id]){delete saved[p.id];note('Removed from your wishlist.')}else{saved[p.id]=1;note('Saved to your wishlist.');track('add_to_wishlist',p)}if(!write(shortKey,saved))note('Your browser could not save the wishlist.');sync();return}
 const step=e.target.closest('[data-qty-step]');if(step&&!step.disabled){const id=step.closest('[data-qty-picker]').dataset.qtyPicker;qty[id]=(qty[id]||1)+Number(step.dataset.qtyStep);sync();return}
 const b=e.target.closest('[data-buy]');if(b&&!b.disabled){const p=byId.get(b.dataset.buy);if(!p||!cfg?.products?.includes(p.id))return;const limit=maxFor(p),n=p.digital?1:(qty[p.id]||1);if((cart[p.id]||0)+n>limit){note('Maximum available quantity selected.');return}cart[p.id]=(cart[p.id]||0)+n;if(write(cartKey,cart)){note(p.name+' added to your cart.');track('add_to_cart',p,n);location.href='cart.html'}else note('Your browser could not save the cart.');sync()}
});
const menu=$('menuToggle');menu?.addEventListener('click',()=>{let open=$('navLinks').classList.toggle('open');menu.setAttribute('aria-expanded',String(open))});$('navLinks')?.addEventListener('click',()=>{$('navLinks').classList.remove('open');menu?.setAttribute('aria-expanded','false')});
 for(const f of document.querySelectorAll('[data-email-form]'))f.addEventListener('submit',e=>{e.preventDefault();if(!f.reportValidity())return;const data=new FormData(f);const msg=[];for(const [k,v] of data){if(k!=='Consent')msg.push(k+': '+v)}const url='mailto:'+f.dataset.emailForm+'?subject='+encodeURIComponent(f.dataset.subject)+'&body='+encodeURIComponent(msg.join('\n'));location.href=url;const status=f.querySelector('[role=status]');if(status)status.textContent='Your email draft is ready in your email app. Please send it there.'});
 const id=document.body.dataset.detail;if(id&&byId.has(id))track('view_item',byId.get(id));
 sync();
 // Unavailable or unverified backends fail closed. GitHub Pages is preview-only.
 if(!location.hostname.endsWith('.github.io')&&window.WTG_LIVE_PAYMENT_API){const timer=AbortSignal.timeout?.(5000);fetch(window.WTG_LIVE_PAYMENT_API+'/config',{cache:'no-store',...(timer?{signal:timer}:{})}).then(r=>r.ok?r.json():null).then(d=>{if(d&&Array.isArray(d.products)&&d.products.every(id=>byId.has(id)))cfg=d;sync()}).catch(()=>{})}
 window.addEventListener('pageshow',()=>{saved=read(shortKey);cart=read(cartKey);sync()});
})();
