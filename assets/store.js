(()=>{'use strict';
const gifts=(window.WTG_GIFTS||[]).filter(x=>x.actual), byId=new Map(gifts.map(p=>[p.id,p])), $=id=>document.getElementById(id), money=n=>'₹'+n.toLocaleString('en-IN');
const shortKey='wtg-cart';
const read=k=>{try{const raw=JSON.parse(localStorage.getItem(k)||'{}')||{};return Object.fromEntries(gifts.filter(p=>Number.isInteger(raw[p.id])&&raw[p.id]>0).map(p=>[p.id,Math.min(raw[p.id],p.digital?1:20)]))}catch{return {}}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch{return false}};
let saved=read(shortKey),toastTimer;
const count=b=>Object.keys(b).length;
const track=(name,p,n=1)=>window.WTG_ANALYTICS?.(name,{currency:'INR',value:p.price*n,items:[{item_id:p.id,item_name:p.name,price:p.price,quantity:n}]});
function note(s){const el=$('toast');if(!el)return;el.textContent=s;el.hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.hidden=true,3500)}
function sync(){
 document.querySelectorAll('[data-short-count]').forEach(n=>n.textContent=count(saved));
 for(const b of document.querySelectorAll('[data-save]')){const p=byId.get(b.dataset.save);if(!p)continue;const yes=!!saved[p.id];b.setAttribute('aria-pressed',String(yes));b.setAttribute('aria-label',(yes?'Remove ':'Save ')+p.name);b.textContent=yes?'♥':'♡'}

}
document.addEventListener('click',e=>{
 const s=e.target.closest('[data-save]');if(s){const p=byId.get(s.dataset.save);if(!p)return;if(saved[p.id]){delete saved[p.id];note('Removed from your wishlist.')}else{saved[p.id]=1;note('Saved to your wishlist.');track('add_to_wishlist',p)}if(!write(shortKey,saved))note('Your browser could not save the wishlist.');sync();return}
});
const menu=$('menuToggle');menu?.addEventListener('click',()=>{let open=$('navLinks').classList.toggle('open');menu.setAttribute('aria-expanded',String(open))});$('navLinks')?.addEventListener('click',()=>{$('navLinks').classList.remove('open');menu?.setAttribute('aria-expanded','false')});
 for(const f of document.querySelectorAll('[data-email-form]'))f.addEventListener('submit',e=>{e.preventDefault();if(!f.reportValidity())return;const data=new FormData(f);const msg=[];for(const [k,v] of data){if(k!=='Consent')msg.push(k+': '+v)}const url='mailto:'+f.dataset.emailForm+'?subject='+encodeURIComponent(f.dataset.subject)+'&body='+encodeURIComponent(msg.join('\n'));location.href=url;const status=f.querySelector('[role=status]');if(status)status.textContent='Your email draft is ready in your email app. Please send it there.'});
 const id=document.body.dataset.detail;if(id&&byId.has(id))track('view_item',byId.get(id));
 sync();
 window.addEventListener('pageshow',()=>{saved=read(shortKey);sync()});
 window.addEventListener('wtg-wishlist-changed',()=>{saved=read(shortKey);sync()});
})();
