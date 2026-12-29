(()=>{'use strict';
const list=document.getElementById('list'), total=document.getElementById('shortItemsTotal'), itemCount=document.getElementById('itemCount'), enquiry=document.getElementById('enquire'), feedback=document.getElementById('feedback'), gifts=(window.WTG_GIFTS||[]).filter(p=>p.actual);
if(!list)return;
const read=()=>{try{return JSON.parse(localStorage.getItem('wtg-cart')||'{}')||{}}catch{return {}}};
const fmt=n=>'₹'+n.toLocaleString('en-IN');
let selected=[];
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
const message=()=>['Hello What To Gift?™,','', 'I’m interested in these gifts:',...selected.map(p=>'• '+p.name+' — '+fmt(p.price)), '', 'Please let me know when availability and delivery are confirmed. I understand this is a non-binding enquiry and does not reserve stock or place an order.'].join('\n');
function render(){const data=read();selected=gifts.filter(p=>Number.isInteger(data[p.id])&&data[p.id]>0);list.replaceChildren();itemCount.textContent=selected.length+' item'+(selected.length===1?'':'s');total.textContent=fmt(selected.reduce((sum,p)=>sum+p.price,0));enquiry.hidden=!selected.length;document.getElementById('briefButton').disabled=!selected.length;
if(!selected.length){const empty=el('p','Your wishlist is empty. Explore our gifts and tap the heart to save your favourites.');empty.style.padding='20px 0';list.append(empty);return}
for(const p of selected){const row=el('article','','wishlist-row'),img=el('img');img.src=p.image;img.alt=p.name;img.loading='lazy';const info=el('div'),name=el('a',p.name);name.href=p.page;name.className='item-name';info.append(name,el('p','Pre-order · '+fmt(p.price)));const remove=el('button','Remove','outline');remove.type='button';remove.setAttribute('aria-label','Remove '+p.name);remove.onclick=()=>{const data=read();delete data[p.id];try{localStorage.setItem('wtg-cart',JSON.stringify(data));render();window.dispatchEvent(new Event('wtg-wishlist-changed'))}catch{feedback.hidden=false;feedback.textContent='Your browser could not update the wishlist.'}};row.append(img,info,remove);list.append(row)}
enquiry.href='mailto:connect.thegiftingstore@gmail.com?subject='+encodeURIComponent('Pre-order gift enquiry')+'&body='+encodeURIComponent(message());}
document.getElementById('briefButton').addEventListener('click',async()=>{if(!selected.length)return;feedback.hidden=false;try{await navigator.clipboard.writeText(message());feedback.textContent='Your gifting shortlist has been copied.'}catch{feedback.textContent='Copy is unavailable. You can send the enquiry by email.'}});
window.addEventListener('pageshow',render);window.addEventListener('storage',render);render();
})();