/* Live checkout; inactive without a configured and enabled production Worker. */
(()=>{
 if(new URLSearchParams(location.search).get('razorpay-test')==='1')return;
 const raw=window.WTG_LIVE_PAYMENT_API||'';
 let api;
 try{const u=new URL(raw);if(u.protocol==='https:'&&u.hostname.endsWith('.workers.dev')&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password)api=u.origin}catch{}
 if(!api)return;
 const el=id=>document.getElementById(id),button=el('paymentButton'),status=el('paymentStatus'),retry=el('paymentRetry'),delivery=el('deliveryDetails'),form=el('deliveryForm'),shippingFields=el('shippingFields');
 const previous=window.updateTestCheckout;
 const codButton=document.createElement('button');codButton.type='button';codButton.className='outline';codButton.textContent='Place COD order';codButton.hidden=true;button.before(codButton);
 const codInfo=document.createElement('p');codInfo.className='note';codInfo.hidden=true;codButton.before(codInfo);
 const storageKey='wtg-live-reference';
 let cfg=null,busy=false,pending=null,sdk,result='',downloadReference=null;
 try{pending=sessionStorage.getItem(storageKey)}catch{}
 if(pending&&!/^[a-f0-9]{32}$/.test(pending))pending=null;
 function savePending(value){pending=value;try{if(value)sessionStorage.setItem(storageKey,value);else sessionStorage.removeItem(storageKey)}catch{}}
 function cart(){return gifts.filter(g=>basketQty(g.id)>0).map(g=>({id:g.id,quantity:basketQty(g.id),price:g.price,digital:!!g.digital}))}
 function message(text){result=text;status.textContent=text;status.hidden=reviewMode==='shortlist'||!text}
 function subtotal(items){return items.reduce((s,i)=>s+i.price*i.quantity,0)*100}
 function total(items){return subtotal(items)+(items.some(i=>!i.digital)?cfg.shippingFee||0:0)}
 function codEligible(items){return !!cfg?.cod&&items.length>0&&items.every(i=>!i.digital&&cfg.products.includes(i.id)&&i.quantity<=20)&&(cfg.codBasis==='subtotal'?subtotal(items):total(items))<cfg.codLimit}
 const disclosure=document.createElement('p');disclosure.className='note';disclosure.textContent='Your contact and delivery details are stored privately to process your order. For online payments, payment details are handled by Razorpay. We use your selected contact channel for manual order updates.';
 const consent=document.createElement('label');consent.className='note';const agree=document.createElement('input');agree.type='checkbox';agree.required=true;consent.append(agree,document.createTextNode(' I confirm the order and delivery details and agree to their use for fulfilment.'));
 form.append(disclosure,consent);
 const shippingSummary=document.createElement('p');shippingSummary.className='notice';delivery.append(shippingSummary);
 const downloadButton=document.createElement('button');downloadButton.type='button';downloadButton.className='primary';downloadButton.textContent='Download The Little Reset';downloadButton.hidden=true;retry.after(downloadButton);
 downloadButton.addEventListener('click',async()=>{if(!downloadReference)return;downloadButton.disabled=true;try{const response=await fetch(api+'/download',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({reference:downloadReference}),cache:'no-store'});if(!response.ok)throw Error('Download unavailable. Please contact the store with your reference.');const url=URL.createObjectURL(await response.blob());const a=document.createElement('a');a.href=url;a.download='The-Little-Reset-2027.zip';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}catch(e){message(e.message)}finally{downloadButton.disabled=false}});
 try{downloadReference=sessionStorage.getItem('wtg-paid-download')}catch{}
 function update(){
  previous?.();
  if(!cfg?.enabled)return;
  const items=cart(),visible=reviewMode==='cart',physical=items.some(i=>!i.digital),allowed=items.length>0&&items.every(i=>cfg.products.includes(i.id)&&i.quantity<=20&&(i.id!=='little-reset'||i.quantity===1));
  button.hidden=!visible;button.disabled=!allowed||!cfg.online||busy||!!pending;button.style.opacity=button.disabled?'.55':'1';button.style.cursor=button.disabled?'not-allowed':'pointer';button.title='';
  delivery.hidden=!visible||!allowed;el('codPanel').hidden=true;
 const canCod=allowed&&codEligible(items);codInfo.hidden=!visible||!cfg.cod||!items.length;codInfo.textContent='Cash on delivery is available for physical orders with '+(cfg.codBasis==='subtotal'?'a product subtotal':'a final payable total')+' below ₹300. Digital products require online payment.';codButton.hidden=!visible||!canCod;codButton.disabled=!canCod||busy||!!pending;codButton.textContent='Place cash on delivery order · '+money(total(items)/100);
  el('fillDemoDelivery').hidden=true;delivery.querySelector('.codTag').textContent='Secure checkout';
  delivery.querySelector('p').textContent='Provide your contact details so we can process your order.';
  form.querySelector('p.note').textContent='Fields marked * are required. Choose email, WhatsApp, or both for manual order confirmation and delivery updates from the store.';
  el('deliveryHeading').textContent=physical?'Contact & delivery details':'Contact details (digital journal)';
  shippingFields.hidden=!physical;shippingFields.disabled=!physical;
  el('updatePreference').closest('.field').hidden=false;el('updatePreference').disabled=false;
  const texts=[];if(physical&&cfg.physicalDelivery)texts.push(cfg.physicalDelivery);if(items.some(i=>i.digital)&&cfg.digitalDelivery)texts.push(cfg.digitalDelivery);
  shippingSummary.textContent=allowed?('Shipping: '+money(physical?cfg.shippingFee/100:0)+' · Total: '+money(total(items)/100)+(texts.length?' · '+texts.join(' · '):'')):'';
  el('reviewNotice').textContent=!items.length?'Your cart is empty.':allowed?'Review contact and delivery details, then choose online payment via Razorpay or eligible Cash on Delivery.':'Some gifts are not available for online payment. Remove concept items or unavailable products to proceed.';
  button.textContent=allowed&&cfg.online?'Pay '+money(total(items)/100)+' via Razorpay':'Online payment unavailable for this cart';
  downloadButton.hidden=!visible||!downloadReference;retry.hidden=!visible||!pending||busy;retry.textContent='Check existing order status';status.hidden=!visible||!result;status.textContent=result;
 }
 window.updateTestCheckout=update;
 async function post(path,body){const r=await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'Checkout unavailable.'),{httpStatus:r.status});return data}
 async function load(){if(window.Razorpay)return;if(!sdk)sdk=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>window.Razorpay?resolve():reject(Error('Could not load payment checkout.'));s.onerror=()=>{s.remove();reject(Error('Could not load payment checkout.'))};document.head.append(s)}).catch(e=>{sdk=null;throw e});return sdk}
 function success(data){
   if(data.digitalDownload){downloadReference=data.reference;try{sessionStorage.setItem('wtg-paid-download',data.reference)}catch{}}
   savePending(null);
   for(const i of (data.items||[]))if(basketQty(i.id)>0)setFinal(i.id,Math.max(0,basketQty(i.id)-i.quantity));
   message('Payment verified. Order reference: '+data.reference+'. Payment ID: '+data.paymentId+'. Your order is recorded for fulfilment. Please keep these references.'+(data.digitalDownload?' Your digital download is ready.':''));
 }
 function codSuccess(data){savePending(null);for(const i of data.items||[])if(basketQty(i.id)>0)setFinal(i.id,Math.max(0,basketQty(i.id)-i.quantity));message('COD order received. Reference: '+data.reference+'. Amount payable on delivery: '+money(data.amount/100)+'. We will contact you using your selected preference to confirm the order. Keep your reference.');}
 async function check(){
  if(!pending)return;busy=true;update();message('Checking payment status…');
  try{const data=await post('/status',{reference:pending});if(data.method==='cod'&&['cod_pending','cod_confirmed','cod_dispatched','cod_paid'].includes(data.status)){codSuccess(data)}else if(data.verified&&data.status==='paid'){success(data)}else{message('This order is not confirmed as paid yet. Reference: '+pending+'. Please do not pay again until the store confirms status. Contact connect.thegiftingstore@gmail.com if you need help.')}}catch(e){message(e.message+' Reference: '+pending+'. Do not pay again until reconciled.')}finally{busy=false;update()}
 }
 retry.addEventListener('click',check);
 codButton.addEventListener('click',async()=>{if(codButton.disabled||!form.reportValidity())return;const items=cart(),amount=total(items),reference=crypto.randomUUID().replaceAll('-','');const details=Object.fromEntries(new FormData(form));details.personalisation=el('customNote').value;busy=true;update();message('Submitting COD order…');try{savePending(reference);const res=await post('/cod',{reference,items:items.map(({id,quantity})=>({id,quantity})),amount,contact:details});if(res.method!=='cod'||res.status!=='cod_pending'||res.reference!==reference||res.amount!==amount)throw Error('Order could not be confirmed.');codSuccess(res)}catch(e){if([400,403,415,429,503].includes(e.httpStatus))savePending(null);message(e.message+(pending?' Check existing order status before placing another order.':''))}finally{busy=false;update()}});
 button.addEventListener('click',async()=>{
  if(!cfg?.enabled||button.disabled||!form.reportValidity())return;
  const items=cart(),amount=total(items),reference=crypto.randomUUID().replaceAll('-','');
  const details=Object.fromEntries(new FormData(form));details.personalisation=el('customNote').value;
  busy=true;update();message('Preparing secure online payment…');
  try{
   await load();savePending(reference);
   const order=await post('/orders',{reference,items:items.map(({id,quantity})=>({id,quantity})),amount,contact:details});
   if(order.reference!==reference||order.amount!==amount||order.currency!=='INR'||!/^rzp_live_/.test(order.keyId||'')||!/^order_/.test(order.orderId||'')||order.status!=='created')throw Error('Order details could not be confirmed.');
   let handled=false;
   const rz=new window.Razorpay({key:order.keyId,amount:order.amount,currency:'INR',order_id:order.orderId,name:'What to Gift | The Gifting Store',description:'Order '+reference,theme:{color:'#76293e'},prefill:{name:details.buyerName,email:details.buyerEmail,contact:details.buyerPhone},
    handler:async value=>{handled=true;message('Verifying payment with our server…');try{const res=await post('/verify',{reference,...value});if(res.verified&&res.status==='paid')success(res);else message('Payment not yet captured. Use Check existing order status; do not pay again.')}catch(e){message(e.message+' Use Check existing order status; do not pay again.')}finally{busy=false;update()}},
    modal:{ondismiss:()=>{if(!handled){busy=false;message('Payment window closed. Check order status before attempting another payment; reference '+reference+'.');update()}}}});
   rz.on('payment.failed',()=>message('Payment failed or was interrupted. You may retry within Razorpay; otherwise check this order status.'));
   rz.open();
  }catch(e){busy=false;if([400,403,415,429].includes(e.httpStatus))savePending(null);message(e.message+(pending?' Reference: '+pending+'. Check order status before trying again.':' No payment started.'));update()}
 });
 fetch(api+'/config',{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
  if(data?.enabled===true&&Array.isArray(data.products)&&data.products.every(x=>['calendar','futures','little-reset'].includes(x))){cfg=data;update();if(pending)check()}
 }).catch(()=>{});
})();
