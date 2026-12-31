/* Discover gifts without changing inventory, pricing, cart or payment handling. */
(()=>{
  'use strict';
  const form=document.getElementById('gift-finder');
  const grid=document.querySelector('#collection .product-grid');
  const catalogue=Array.isArray(window.WTG_GIFTS)?window.WTG_GIFTS.filter(p=>p.actual):[];
  if(!form||!grid||!catalogue.length)return;
  const byId=new Map(catalogue.map(p=>[p.id,p]));
  const cards=[...grid.querySelectorAll('[data-product]')].map((el,i)=>({el,p:byId.get(el.dataset.product),i})).filter(x=>x.p);
  if(!cards.length)return;
  const $=id=>document.getElementById('discovery-'+id);
  const inputs=['search','recipient','occasion','budget','sort'].map($);
  if(inputs.some(x=>!x))return;
  // Guided shopping: show clear, optional next steps based on the shopper's intent.
  const heroActions=document.querySelector('.gift-hero-actions');
  if(heroActions){
    const quick=document.createElement('div');
    quick.className='gift-quick-choices';
    quick.setAttribute('role','group');
    quick.setAttribute('aria-label','Choose a gift by purpose');
    const prompt=document.createElement('p');
    prompt.textContent='What kind of gift feels right?';
    prompt.style.cssText='margin:20px 0 9px;font-weight:600;color:var(--wine);font-size:13px';
    quick.append(prompt);
    const choices=document.createElement('div');
    choices.style.cssText='display:flex;flex-wrap:wrap;gap:8px';
    const options=[
      ['calendar','calendar-product','Plan a fresh start'],
      ['futures','futures-product','Give a keepsake'],
      ['little-reset','journal-product','A little self-care']
    ];
    for(const [id,anchor,label] of options){
      if(!byId.has(id)||!document.getElementById(anchor))continue;
      const a=document.createElement('a');
      a.href='#'+anchor;
      a.dataset.discoveryCategory=id;
      a.className='btn secondary';
      a.style.cssText='font-size:12px;padding:9px 12px;min-height:40px';
      a.textContent=label;
      choices.append(a);
    }
    quick.append(choices);
    if(choices.children.length)heroActions.before(quick);
  }
  const categories=[...document.querySelectorAll('[data-discovery-category]')];
  let category='';
  // Match the current displayed price, including a live introductory offer.
  const previewPrice=({el,p})=>{
    const node=el.querySelector('.price');
    const label=node?.querySelector('strong')?.textContent||node?.textContent||'';
    const matches=label.replace(/,/g,'').match(/\d+(?:\.\d+)?/g);
    return matches?.length?Number(matches[matches.length-1]):Number(p.price);
  };
  const normalize=s=>String(s||'').toLowerCase().normalize('NFKD');
  function apply(){
    const [q,recipient,occasion,budget,sort]=inputs.map(x=>x.value);
    const words=normalize(q).trim().split(/\s+/).filter(Boolean);
    let visible=0;
    for(const item of cards){
      const {el,p}=item;
      const text=normalize([p.name,p.category,p.desc,p.cat,el.querySelector('.productbody')?.textContent].join(' '));
      const match=(!category||p.id===category)&&words.every(w=>text.includes(w))&&(!recipient||p.rec?.includes(recipient))&&(!occasion||p.occ?.includes(occasion))&&(!budget||previewPrice(item)<Number(budget));
      el.hidden=!match;
      if(match)visible++;
    }
    const order=[...cards].sort((a,b)=>sort==='asc'?previewPrice(a)-previewPrice(b)||a.i-b.i:sort==='desc'?previewPrice(b)-previewPrice(a)||a.i-b.i:a.i-b.i);
    // Only move cards when order really changed; this preserves button focus during updates.
    order.forEach((item,index)=>{if(grid.children[index]!==item.el)grid.insertBefore(item.el,grid.children[index]||null)});
    $('count').textContent=visible+' '+(visible===1?'gift':'gifts')+(category?' in this collection':'');
    $('empty').hidden=visible>0;
    $('clear').hidden=!category&&!inputs.some(x=>x.value);
    categories.forEach(a=>{if(a.dataset.discoveryCategory===category)a.setAttribute('aria-current','true');else a.removeAttribute('aria-current')});
  }
  function clear(){category='';form.reset();apply()}
  form.addEventListener('submit',e=>{e.preventDefault();apply()});
  inputs.forEach(x=>x.addEventListener(x.type==='search'?'input':'change',apply));
  $('clear').addEventListener('click',clear);
  heroActions?.querySelector('a[href="#collection"]')?.addEventListener('click',clear);
  $('reset').addEventListener('click',()=>{clear();$('search').focus()});
  categories.forEach(a=>a.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button!==0)return;
    e.preventDefault();form.reset();category=a.dataset.discoveryCategory;apply();
    document.getElementById('collection').scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'});
  }));
  // Re-evaluate when the commerce script updates current prices or availability.
  const observer=new MutationObserver(apply);
  cards.forEach(({el})=>{const price=el.querySelector('.price');if(price)observer.observe(price,{childList:true,subtree:true,characterData:true})});
  form.hidden=false;$('result').hidden=false;apply();
})();
