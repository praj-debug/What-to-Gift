/* Separate shortlist and checkout pages, sharing the storefront selection keys. */
(()=>{
 const gifts=window.WTG_GIFTS||[],byId=new Map(gifts.map(g=>[g.id,g])),page=document.body.dataset.page,$=id=>document.getElementById(id),money=n=>'₹'+Number(n).toLocaleString('en-IN',{maximumFractionDigits:2});
 const KEYS={short:'wtg-cart',cart:'wtg-final-cart',ref:'wtg-live-reference',ctx:'wtg-live-context',download:'wtg-paid-download'};
 const read=(key,store=localStorage)=>{try{return JSON.parse(store.getItem(key)||'{}')||{}}catch{return {}}};
 const qtyLimit=g=>g.digital?1:g.actual?10:999;
 const readBasket=key=>{const raw=read(key),out={};for(const g of gifts){const n=Number(raw[g.id]);if(Number.isInteger(n)&&n>0)out[g.id]=Math.min(n,qtyLimit(g))}return out};
 let shortlist=readBasket(KEYS.short),cart=readBasket(KEYS.cart);
 function save(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
 function selected(basket){return gifts.filter(g=>basket[g.id]>0).map(g=>({...g,quantity:basket[g.id]}))}
 const count=basket=>Object.values(basket).reduce((s,n)=>s+n,0);
 let livePrices=null,calendarOffer=null;
 const lineCost=(g,cartPricing=false)=>{const price=cartPricing&&Number.isSafeInteger(livePrices?.[g.id])?livePrices[g.id]/100:g.price;return price*g.quantity-(cartPricing&&g.id==='calendar'&&calendarOffer?.available>0&&calendarOffer.paid<calendarOffer.limit?(calendarOffer.regularPrice-calendarOffer.offerPrice)/100:0)};
 const sum=(items,cartPricing=false)=>items.reduce((s,i)=>s+lineCost(i,cartPricing),0);
 function text(tag,value,className){const n=document.createElement(tag);if(className)n.className=className;n.textContent=value;return n}
 function btn(label,cls,action){const n=text('button',label,cls);n.type='button';n.onclick=action;return n}
 function imgFor(g){return {calendar:'assets/calendar-cover.webp?v=20271223',futures:'assets/futures-original-cover.webp','little-reset':'assets/little-reset-cover.webp'}[g.id]}
 function render(){
  $('shortCount').textContent=count(shortlist);$('cartCount').textContent=count(cart);
  const isShort=page==='shortlist',basket=isShort?shortlist:cart,items=selected(basket),list=$('list');
  $('itemCount').textContent=count(basket)+' '+(count(basket)===1?'item':'items');list.replaceChildren();
  if(!items.length){const empty=text('div','','empty');empty.append(text('h2',isShort?'Your shortlist is empty':'Your cart is empty'),text('p',isShort?'Explore the store and shortlist your favourite gifts.':'Review your shortlist and add the gifts you want to buy.'));const a=text('a',isShort?'Explore gifts':'Open shortlist','primary');a.href=isShort?'index.html#collection':'shortlist.html';empty.append(a);list.append(empty)}
  for(const g of items){
   const item=text('article','','item'),thumb=text('div','','thumb'),img=imgFor(g);if(img){const image=document.createElement('img');image.alt=g.name;image.src=img;image.loading='lazy';image.onerror=()=>{image.remove();thumb.textContent=g.icon||'🎁'};thumb.append(image)}else thumb.textContent=g.icon||'🎁';
   const body=text('div','',''),title=text('div',g.name,'itemName'),meta=text('div',(g.id==='calendar'&&!isShort&&calendarOffer?.available>0?money(calendarOffer.offerPrice/100)+' first calendar; '+money(calendarOffer.regularPrice/100)+' additional':(g.actual?money(!isShort&&Number.isSafeInteger(livePrices?.[g.id])?livePrices[g.id]/100:g.price):'Est. '+money(g.price))+' / gift')+' · '+(g.digital?'Digital journal':g.actual?'Physical product':'Custom concept'),'itemMeta'),actions=text('div','','itemActions');
   const qt=text('div','','qt'),minus=btn('−','',()=>change(g.id,-1)),plus=btn('+','',()=>change(g.id,1));minus.setAttribute('aria-label','Decrease '+g.name+' quantity');plus.setAttribute('aria-label','Increase '+g.name+' quantity');minus.disabled=g.quantity===1;plus.disabled=g.quantity>=qtyLimit(g);qt.append(minus,text('output',String(g.quantity)),plus);actions.append(qt);
   if(isShort){if(g.actual){const transfer=btn(cart[g.id]===g.quantity?'In cart':cart[g.id]?'Update cart':'Review in cart','outline small',()=>{cart[g.id]=g.quantity;save(KEYS.cart,cart);render();feedback(g.name+' added to cart. Your shortlist stays saved.')});transfer.disabled=cart[g.id]===g.quantity;actions.append(transfer)}else{const contact=text('a','Enquire','outline small');contact.href='mailto:connect.thegiftingstore@gmail.com?subject='+encodeURIComponent('Gift enquiry: '+g.name);actions.append(contact)}}
   body.append(title,meta,actions);const right=text('div','','itemEnd');right.append(text('strong',(g.actual?'':'Est. ')+money(lineCost(g,!isShort)),'itemPrice'),btn('Remove','remove',()=>{delete basket[g.id];save(isShort?KEYS.short:KEYS.cart,basket);render()}));item.append(thumb,body,right);list.append(item)
  }
  if(isShort){$('shortItemsTotal').textContent=money(sum(items));$('addAll').disabled=!items.some(g=>g.actual&&cart[g.id]!==g.quantity)}
  else renderCheckout(items);
 }
 function change(id,delta){const g=byId.get(id);if(!g)return;const isShort=page==='shortlist',basket=isShort?shortlist:cart;basket[id]=Math.min(qtyLimit(g),Math.max(1,basket[id]+delta));save(isShort?KEYS.short:KEYS.cart,basket);render()}
 function feedback(msg){const n=$('feedback');if(n){n.hidden=false;n.textContent=msg}}
 if(page==='shortlist'){
  $('addAll').onclick=()=>{for(const g of selected(shortlist))if(g.actual)cart[g.id]=g.quantity;save(KEYS.cart,cart);location.href='cart.html'};
  $('briefButton').onclick=async()=>{let brief='';try{brief=sessionStorage.getItem('wtg-gift-brief')||''}catch{};const items=selected(shortlist);if(!brief&&!items.length){feedback('Shortlist a gift or prepare a corporate brief first.');return}const content='THE GIFTING STORE — Gifting brief\n'+brief+'\n\n'+items.map(i=>i.name+' × '+i.quantity+' ('+(i.actual?'':'estimated ')+money(i.price*i.quantity)+')').join('\n');try{await navigator.clipboard.writeText(content);feedback('Gift brief copied.')}catch{feedback('Copy unavailable.' )}};
  render();window.addEventListener('pageshow',()=>{shortlist=readBasket(KEYS.short);cart=readBasket(KEYS.cart);render()});return;
 }
 const showcaseHost=location.hostname=== 'praj-debug.github.io'||(location.hostname||'').endsWith('.github.io');
 let api='',cfg=null,loading=true,busy=false,modalOpen=false,noticeOverride='',noticeKind='',pending=null,ctx=null,downloadRef=null,sdkPromise;
 const form=$('checkoutForm'),checkoutButton=$('checkoutButton'),retry=$('retryButton'),download=$('downloadButton'),online=$('onlineMethod'),cod=$('codMethod');
 try{const u=new URL(window.WTG_LIVE_PAYMENT_API);if(u.protocol==='https:'&&u.hostname.endsWith('.workers.dev')&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password)api=u.origin}catch{}
 try{pending=sessionStorage.getItem(KEYS.ref);ctx=JSON.parse(sessionStorage.getItem(KEYS.ctx)||'null');downloadRef=sessionStorage.getItem(KEYS.download)}catch{}
 if(pending&&!/^[a-f0-9]{32}$/.test(pending))pending=null;
 if(!ctx||ctx.reference!==pending||!/^order_[A-Za-z0-9]+$/.test(ctx.orderId||'')||!/^rzp_live_[A-Za-z0-9]+$/.test(ctx.keyId||'')||!Number.isSafeInteger(ctx.amount))ctx=null;
 try{$('personalisation').value=localStorage.getItem('wtg-note')||''}catch{}
 function pendingSave(ref,context){pending=ref;ctx=context||null;try{if(ref)sessionStorage.setItem(KEYS.ref,ref);else sessionStorage.removeItem(KEYS.ref);if(ctx)sessionStorage.setItem(KEYS.ctx,JSON.stringify(ctx));else sessionStorage.removeItem(KEYS.ctx)}catch{}}
 function availability(items){
  const physical=items.some(i=>!i.digital),actual=items.length>0&&items.every(i=>i.actual),valid=actual&&!!cfg?.enabled&&items.every(i=>cfg.products?.includes(i.id)&&(!Number.isSafeInteger(cfg.remaining?.[i.id])||i.quantity<=cfg.remaining[i.id])),shipping=physical?5000:0;
  const feeMatches=!physical||cfg?.shippingFee===shipping,pricesMatch=items.every(i=>Number.isSafeInteger(livePrices?.[i.id])),subtotal=sum(items,true)*100,amount=subtotal+shipping;
  return {physical,actual,valid:valid&&feeMatches&&pricesMatch,feeMatches,shipping,subtotal,amount,online:valid&&feeMatches&&pricesMatch&&cfg.online===true,cod:valid&&feeMatches&&pricesMatch&&cfg.cod===true&&cfg.codBasis==='total'&&cfg.codLimit===30000&&physical&&items.every(i=>!i.digital)&&amount<30000};
 }
 function showNotice(msg,kind=''){const n=$('checkoutNotice');n.textContent=msg;n.className='notice'+(kind?' '+kind:'')}
 function message(msg,kind=''){noticeOverride=msg;noticeKind=kind;showNotice(msg,kind)}
 function renderCheckout(items){
  const a=availability(items),breakdown=$('breakdown');breakdown.replaceChildren();
  for(const i of items){const row=text('div','','summaryLine');row.append(text('span',i.name+' × '+i.quantity),text('b',(i.actual?'':'Est. ')+money(lineCost(i,true))));breakdown.append(row)}
  const offerNote=$('offerNote'),discount=items.some(i=>i.id==='calendar')&&calendarOffer?.available>0?(calendarOffer.regularPrice-calendarOffer.offerPrice)/100:0;
  if(offerNote){offerNote.hidden=!discount;offerNote.textContent=discount?'New Year saving applied: '+money(discount)+' (one calendar per paid order).':'';}
  const region=$('deliveryRegion');if(region)region.textContent='Delivery in '+(cfg?.deliveryRegion||'Maharashtra');
  const state=form.elements.deliveryState;if(state){state.value=cfg?.deliveryRegion==='India'?'Maharashtra':(cfg?.deliveryRegion||'Maharashtra');state.readOnly=cfg?.deliveryRegion!=='India';}
  $('subtotal').textContent=money(a.subtotal/100);$('shipping').textContent=a.shipping?money(a.shipping/100):'Free';$('total').textContent=money(a.amount/100);$('deliveryEstimate').textContent=cfg?.enabled?[a.physical?cfg.physicalDelivery:null,items.some(i=>i.digital)?cfg.digitalDelivery:null].filter(Boolean).join(' · '):'Estimated total · checkout is not open.';
  $('shippingFields').hidden=!a.physical;$('shippingFields').disabled=!a.physical;form.hidden=!items.length||!!pending||(!a.online&&!a.cod);
  online.disabled=!a.online;cod.disabled=!a.cod;
  if(online.checked&&!a.online&&a.cod)cod.checked=true;
  if(cod.checked&&!a.cod&&a.online)online.checked=true;
  $('codNote').textContent=a.cod?'Pay the full total when your physical gifts arrive.':'COD is available only for physical orders with a final total below ₹300.';
  if(!noticeOverride){
   if(loading)showNotice('Checking checkout availability…');
   else if(!items.length)showNotice('Add gifts from your shortlist to proceed.');
   else if(!a.actual)showNotice('Remove estimated concept gifts before checkout. Contact us for a custom quote.');
   else if(showcaseHost)showNotice('Checkout preview. Live payment will be available on the commercial storefront after activation.');
   else if(!cfg?.enabled)showNotice('Online payments and order placement are not yet active. Sign up for availability updates below.');
   else if(!a.feeMatches)showNotice('The payment server must confirm the ₹50 shipping fee. Checkout is temporarily unavailable.');
   else if(!a.valid)showNotice(items.some(i=>i.id==='calendar')&&calendarOffer&&calendarOffer.paid<calendarOffer.limit&&calendarOffer.available===0?'All New Year offer slots are temporarily held in checkout. Check back soon.':'Some products or quantities are unavailable. Reduce the quantity or sign up for availability updates.');
   else if(!a.online&&!a.cod)showNotice('No payment method is available for this cart.');
   else showNotice('Review your details, delivery estimate and payment method.','success');
  }else showNotice(noticeOverride,noticeKind);
  const useCod=cod.checked&&a.cod;
  checkoutButton.disabled=busy||!!pending||(!useCod&&!a.online)||!items.length;
  checkoutButton.textContent=useCod?'Place COD order · '+money(a.amount/100):'Pay '+money(a.amount/100)+' via Razorpay';
  retry.hidden=!pending||busy;retry.textContent='Check existing order status';
  download.hidden=!downloadRef; 
 }
 async function post(path,body){if(!api)throw Error('Payment backend unavailable.');const r=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});let data;try{data=await r.json()}catch{throw Error('Payment backend unavailable.')}if(!r.ok)throw Object.assign(Error(data.error||'Checkout temporarily unavailable.'),{httpStatus:r.status});return data}
 async function loadSdk(){if(window.Razorpay)return;if(!sdkPromise)sdkPromise=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>window.Razorpay?resolve():reject(Error('Could not load Razorpay.'));s.onerror=()=>{s.remove();reject(Error('Could not load Razorpay.'))};document.head.append(s)}).catch(e=>{sdkPromise=null;throw e});return sdkPromise}
 const exitDialog=$('checkoutExitDialog');
 function closeExitPrompt(){if(exitDialog?.open&&typeof exitDialog.close==='function')exitDialog.close();else exitDialog?.removeAttribute('open')}
 function showExitPrompt(){if(!exitDialog||!pending)return;if(!exitDialog.open&&typeof exitDialog.showModal==='function')exitDialog.showModal();else if(!exitDialog.open)exitDialog.setAttribute('open','')}
 $('exitResume')?.addEventListener('click',()=>{closeExitPrompt();checkStatus()});
 $('exitNotify')?.addEventListener('click',()=>closeExitPrompt());
 $('exitDismiss')?.addEventListener('click',()=>closeExitPrompt());
 function success(data,isCod){
  closeExitPrompt();
  if(!isCod)window.WTG_ANALYTICS?.('purchase',{currency:'INR',transaction_id:crypto.randomUUID(),value:data.amount/100,items:(data.items||[]).map(i=>({item_id:i.id,item_name:byId.get(i.id)?.name,price:byId.get(i.id)?.price,quantity:i.quantity}))});
  if(data.digitalDownload){downloadRef=data.reference;try{sessionStorage.setItem(KEYS.download,data.reference)}catch{}}
  pendingSave(null);
  for(const i of data.items||[])if(cart[i.id]>0){const q=Math.max(0,cart[i.id]-i.quantity);if(q)cart[i.id]=q;else delete cart[i.id]}
  save(KEYS.cart,cart);
  const n=$('orderResult');n.hidden=false;n.replaceChildren(text('h2',isCod?'Order received — Cash on Delivery':'Payment verified'),text('p','Order reference: '+data.reference),text('p',(isCod?'Pay on delivery: ':'Amount paid: ')+money(data.amount/100)),text('p',isCod?'We will contact you through your preferred channel to confirm delivery.':'Your order has been recorded. Check the delivery information from checkout and keep your order reference for support.'));if(data.digitalDownload)n.append(text('p','Your download is ready below.'));
  noticeOverride='';noticeKind='';render();n.scrollIntoView({behavior:'smooth',block:'start'});
 }
 function openRazorpay(order,prefill={}){
  let handled=false;modalOpen=true;busy=true;render();message('Opening secure Razorpay checkout…');
  const rz=new window.Razorpay({key:order.keyId,amount:order.amount,currency:'INR',order_id:order.orderId,name:'What to Gift | The Gifting Store',description:'Order '+order.reference,theme:{color:'#76293e'},prefill,
   handler:async value=>{handled=true;modalOpen=false;message('Verifying your payment…');try{const data=await post('/verify',{reference:order.reference,...value});if(data.verified&&data.status==='paid')success(data,false);else message('Payment not yet confirmed. Check order status; please do not pay twice.')}catch(e){message(e.message+' Check existing order status before paying again.','error')}finally{if(!modalOpen)busy=false;render()}},
   modal:{confirm_close:true,ondismiss:()=>{if(!handled){modalOpen=false;busy=false;message('Checkout closed. Check your existing order status before retrying.');render();showExitPrompt()}}}});
  rz.on('payment.failed',()=>message('Payment failed or was interrupted. Retry inside Razorpay or close it and check status. You can also sign up for updates below.','error'));try{rz.open()}catch(e){modalOpen=false;throw e}
 }
 async function checkStatus(){
  if(!pending||busy)return;busy=true;render();message('Checking your existing order…');
  try{const data=await post('/status',{reference:pending});
   if(data.method==='cod'&&['cod_pending','cod_confirmed','cod_dispatched','cod_paid'].includes(data.status))success(data,true);
   else if(data.verified===true&&data.status==='paid')success(data,false);
   else if(data.status==='created'&&ctx&&cfg?.online){await loadSdk();message('Reopening the same payment order.');openRazorpay(ctx);return}
   else message('Order '+pending+' is not yet confirmed. Contact connect.thegiftingstore@gmail.com before placing another order.');
  }catch(e){message(e.message+' Reference: '+pending+'. Contact the store before paying again.','error')}
  finally{if(!modalOpen)busy=false;render()}
 }
 form.addEventListener('change',()=>{noticeOverride='';noticeKind='';render()});
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(checkoutButton.disabled||!form.reportValidity())return;
  const items=selected(cart),a=availability(items),useCod=cod.checked&&a.cod;if(!useCod&&!a.online)return;
  window.WTG_ANALYTICS?.('begin_checkout',{currency:'INR',value:a.amount/100,items:items.map(i=>({item_id:i.id,item_name:i.name,price:i.price,quantity:i.quantity}))});const reference=crypto.randomUUID().replaceAll('-',''),details=Object.fromEntries(new FormData(form));delete details.method;delete details.consent;const payload={reference,items:items.map(({id,quantity})=>({id,quantity})),amount:a.amount,contact:details};
  busy=true;render();message(useCod?'Recording your COD order…':'Preparing your secure payment…');
  try{
   if(!useCod)await loadSdk();pendingSave(reference,null);
   const data=await post(useCod?'/cod':'/orders',payload);
   if(useCod){if(data.method!=='cod'||data.status!=='cod_pending'||data.reference!==reference||data.amount!==a.amount)throw Error('COD order not confirmed.');success(data,true)}
   else{if(data.reference!==reference||data.amount!==a.amount||data.currency!=='INR'||!/^rzp_live_/.test(data.keyId||'')||!/^order_/.test(data.orderId||'')||data.status!=='created')throw Error('Payment order not confirmed.');pendingSave(reference,{reference,orderId:data.orderId,keyId:data.keyId,amount:data.amount});openRazorpay(ctx,{name:details.buyerName,email:details.buyerEmail,contact:details.buyerPhone});return}
  }catch(e){if([400,403,415,429,503].includes(e.httpStatus))pendingSave(null);if(e.httpStatus===409&&pending){try{await post('/status',{reference:pending})}catch(statusError){if(statusError.httpStatus===404){pendingSave(null);await refreshConfig()}}}message(e.message+(pending?' Check existing order status before retrying.':''),'error')}
  finally{if(!modalOpen)busy=false;render()}
 });
 retry.onclick=checkStatus;
 download.onclick=async()=>{if(!downloadRef)return;download.disabled=true;try{const r=await fetch(api+'/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:downloadRef}),cache:'no-store'});if(!r.ok)throw Error('Download unavailable. Contact the store with your order reference.');const url=URL.createObjectURL(await r.blob()),a=document.createElement('a');a.href=url;a.download='The-Little-Reset-2027.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch(e){message(e.message,'error')}finally{download.disabled=false}};
 render();
 async function refreshConfig(){try{const r=await fetch(api+'/config',{cache:'no-store'}),d=r.ok?await r.json():null;if(d&&Array.isArray(d.products)){cfg=d;livePrices=d.prices||null;calendarOffer=d.calendarOffer||null}}catch{cfg=null;livePrices=null;calendarOffer=null}}
 if(api&&!showcaseHost)refreshConfig().finally(()=>{loading=false;render();if(pending)message('An existing order is awaiting confirmation. Use the order status button before trying again.');});
 else {loading=false;render()}
 window.addEventListener('pageshow',e=>{if(e.persisted){shortlist=readBasket(KEYS.short);cart=readBasket(KEYS.cart);render()}});
})();
