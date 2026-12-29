// Production checkout candidate. Disabled unless all live runtime configuration is present.
// Never commit API credentials; keep them in Cloudflare Worker Secrets.
const ORIGIN = 'https://praj-debug.github.io'; // preview only
function storeOrigin(env){try{const u=new URL(env.STORE_ORIGIN||'');if(u.protocol==='https:'&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password&&!u.hostname.endsWith('.github.io'))return u.origin}catch{}return null;}
const CATALOG = Object.freeze({calendar:14900,futures:29900,'little-reset':4900});
const PROMO='new-year-2027', CALENDAR_REGULAR=29900, CALENDAR_DISCOUNT=15000, PROMO_LIMIT=5;
const promoEnabled=env=>!env.OWNER_ORDER&&env.CALENDAR_NEW_YEAR_OFFER_ENABLED==='true';
function sheetReady(env){try{const u=new URL(env.ORDER_SHEET_WEBHOOK_URL||'');return u.protocol==='https:'&&u.hostname==='script.google.com'&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)&&!u.username&&!u.password&&!u.search&&!u.hash&&typeof env.ORDER_SHEET_HMAC_SECRET==='string'&&env.ORDER_SHEET_HMAC_SECRET.length>=32}catch{return false}}
async function offerState(env){
 if(!promoEnabled(env))return null;
 const s=await env.DB.prepare('SELECT paid,reserved FROM new_year_offer_status').bind().first();
 if(!s||!Number.isSafeInteger(s.paid)||!Number.isSafeInteger(s.reserved)||s.paid<0||s.reserved<0||s.paid+s.reserved>PROMO_LIMIT)fail('Calendar offer is temporarily unavailable.',503);
 return {regularPrice:CALENDAR_REGULAR,offerPrice:CALENDAR_REGULAR-CALENDAR_DISCOUNT,paid:s.paid,reserved:s.reserved,available:Math.max(0,PROMO_LIMIT-s.paid-s.reserved),limit:PROMO_LIMIT};
}
const encoder=new TextEncoder();
const orderRe=/^order_[A-Za-z0-9]{1,64}$/;
const payRe=/^pay_[A-Za-z0-9]{1,64}$/;
const refRe=/^[a-f0-9]{32}$/;
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const json=(body,status=200)=>new Response(JSON.stringify(body),{status,headers:{
 'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':ORIGIN,
 'Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type','Vary':'Origin'
}});
function config(env){
 const shipping=String(env.SHIPPING_FEE_PAISE??'');
 const fee=/^\d+$/.test(shipping)?Number(shipping):null;
 const digital=env.DIGITAL_FULFILMENT_ENABLED==='true'&&!!env.DIGITAL_DELIVERY_LABEL?.trim()&&((env.DIGITAL_DELIVERY_MODE==='download'&&!!(env.DIGITAL_KV||env.DIGITAL_FILES))||env.DIGITAL_DELIVERY_MODE==='manual');
 const physical=env.PHYSICAL_FULFILMENT_ENABLED==='true'&&Number.isSafeInteger(fee)&&fee>=0&&fee<=1000000&&!!env.PHYSICAL_DELIVERY_LABEL?.trim();
 const ready=env.LIVE_CHECKOUT_ENABLED==='true'&&!!env.DB&&!!storeOrigin(env)&&(!promoEnabled(env)||env.PHYSICAL_DELIVERY_REGION==='Maharashtra')&&(!(!env.OWNER_ORDER&&env.ORDER_SHEET_SYNC_REQUIRED==='true')||sheetReady(env));
 const online=ready&&/^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID||'')&&!!env.RAZORPAY_KEY_SECRET&&!!env.RAZORPAY_WEBHOOK_SECRET;
 const cod=ready&&physical&&env.COD_ENABLED==='true'&&!promoEnabled(env); // discount is for verified online payments
 const codBasis=env.COD_LIMIT_BASIS==='subtotal'?'subtotal':'total';
 const products=Object.keys(CATALOG).filter(id=>id==='little-reset'?online&&digital:(online||cod)&&physical);
 return {enabled:products.length>0,online,cod,codLimit:30000,codBasis,products,shippingFee:physical?fee:null,digitalDelivery:digital?env.DIGITAL_DELIVERY_LABEL.trim():null,digitalMode:digital?env.DIGITAL_DELIVERY_MODE:null,physicalDelivery:physical?env.PHYSICAL_DELIVERY_LABEL.trim():null,deliveryRegion:env.PHYSICAL_DELIVERY_REGION||'India'};
}
async function publicConfig(env){
 const cfg=config(env);
 if(!cfg.enabled)return cfg;
 try{
  const rows=await env.DB.prepare('SELECT product_id,remaining FROM preorder_remaining').bind().all();
  const remaining=Object.fromEntries((rows.results||[]).filter(r=>Number.isSafeInteger(r.remaining)&&r.remaining>0).map(r=>[r.product_id,r.remaining]));
  // Digital stock is unlimited, but a genuine, privately stored download is required.
  if(cfg.products.includes('little-reset')&&cfg.digitalMode==='download'&&await digitalExists(env))remaining['little-reset']=1;else delete remaining['little-reset'];
  const offer=await offerState(env);
  const products=cfg.products.filter(id=>remaining[id]>0&&!(id==='calendar'&&offer&&offer.paid<PROMO_LIMIT&&offer.available===0));
  return {...cfg,enabled:products.length>0,products,remaining,prices:{...CATALOG,...(offer?{calendar:CALENDAR_REGULAR}:{})},calendarOffer:offer};
 }catch{return {...cfg,enabled:false,online:false,cod:false,products:[]}}
}
function quote(env,items,offer=null){
 const cfg=config(env);
 if(!cfg.enabled)fail('Live checkout is not open.',503);
 if(!Array.isArray(items)||!items.length||items.length>3)fail('Select available products.');
 const seen=new Set();let subtotal=0,physical=false;
 for(const i of items){
  if(!i||!cfg.products.includes(i.id)||seen.has(i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)fail('Product or quantity unavailable.');
  if(i.id==='little-reset'&&i.quantity!==1)fail('Digital download is limited to one per order.');
  seen.add(i.id);subtotal+=(i.id==='calendar'&&offer?CALENDAR_REGULAR:CATALOG[i.id])*i.quantity;physical ||= i.id!=='little-reset';
 }
 let promotion=null;
 if(offer&&seen.has('calendar')&&offer.paid<PROMO_LIMIT){
  if(!offer.available)fail('All remaining New Year offer slots are temporarily held in checkout. Please check again later.',409);
  subtotal-=CALENDAR_DISCOUNT;promotion=PROMO;
 }
 const shipping=physical?cfg.shippingFee:0;
 return {subtotal,shipping,amount:subtotal+shipping,physical,promotion};
}
function contact(body,physical,env={}){
 if(!body||typeof body!=='object')fail('Contact details required.');
 const field=(id,n,required=true)=>{const v=typeof body[id]==='string'?body[id].trim():'';if((required&&!v)||v.length>n)fail('Invalid '+id+'.');return v};
 const c={buyerName:field('buyerName',100),buyerEmail:field('buyerEmail',150),buyerPhone:field('buyerPhone',10),personalisation:field('personalisation',500,false),updatePreference:field('updatePreference',10)};
 if(!['email','whatsapp','both'].includes(c.updatePreference))fail('Select your preferred order update channel.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.buyerEmail)||!(/^[6-9]\d{9}$/).test(c.buyerPhone))fail('Enter valid email and Indian mobile.');
 if(physical){Object.assign(c,{recipientName:field('recipientName',100),addressLine1:field('addressLine1',180),addressLine2:field('addressLine2',180,false),deliveryCity:field('deliveryCity',80),deliveryState:field('deliveryState',80),deliveryPin:field('deliveryPin',6),deliveryNote:field('deliveryNote',250,false),deliveryCountry:'India'});if(!/^[1-9]\d{5}$/.test(c.deliveryPin))fail('Invalid delivery PIN.');if(env.PHYSICAL_DELIVERY_REGION==='Maharashtra'&&c.deliveryState.toLowerCase()!=='maharashtra')fail('Physical delivery is currently limited to Maharashtra.');}
 return c;
}
async function validMac(secret,message,signature){
 if(typeof signature!=='string'||!/^[a-f0-9]{64}$/i.test(signature))return false;
 const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify']);
 const bytes=Uint8Array.from(signature.match(/../g),x=>parseInt(x,16));
 return crypto.subtle.verify('HMAC',key,bytes,typeof message==='string'?encoder.encode(message):message);
}
async function razor(env,path,body){
 const res=await fetch('https://api.razorpay.com/v1/'+path,{method:body?'POST':'GET',headers:{Authorization:'Basic '+btoa(env.RAZORPAY_KEY_ID+':'+env.RAZORPAY_KEY_SECRET),'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
 if(!res.ok)fail('Payment service temporarily unavailable.',502);
 return res.json();
}
const getByRef=(env,ref)=>env.DB.prepare('SELECT * FROM orders WHERE reference = ?').bind(ref).first();
const getByOrder=(env,id)=>env.DB.prepare('SELECT * FROM orders WHERE razorpay_order_id = ?').bind(id).first();
const details=(env,r)=>({reference:r.reference,orderId:r.razorpay_order_id,amount:r.amount,currency:'INR',keyId:env.RAZORPAY_KEY_ID,status:r.status,shipping:r.shipping,paymentId:r.payment_id||null});
async function makeOrder(env,body){
 if(!refRe.test(body.reference||''))fail('Invalid order reference.');
 if(!config(env).online)fail('Online payments are not open.',503);
 const previous=await getByRef(env,body.reference);
 if(previous){
  const old=JSON.parse(previous.details),physical=old.items.some(i=>i.id!=='little-reset');
  const c=contact(body.contact,physical,env);
  if(!!old.ownerOrder!==!!env.OWNER_ORDER||!Array.isArray(body.items)||JSON.stringify(old.items)!==JSON.stringify(body.items.map(i=>({id:i?.id,quantity:i?.quantity})))||JSON.stringify(old.contact)!==JSON.stringify(c)||previous.amount!==body.amount)fail('Order details changed; create a new checkout reference.',409);
  if(!previous.razorpay_order_id)fail('Order creation is pending. Contact the store before paying again.',409);
  return details(env,previous);
 }
 const q=quote(env,body.items,await offerState(env)),c=contact(body.contact,q.physical,env);
 if(body.items.some(i=>i.id==='little-reset')&&env.DIGITAL_DELIVERY_MODE==='download'&&!(await digitalExists(env)))fail('Digital file temporarily unavailable.',503);
 if(body.amount!==q.amount)fail('Price changed; review your total before paying.',409);
 const packed=JSON.stringify({items:body.items.map(i=>({id:i.id,quantity:i.quantity})),contact:c,...(q.promotion?{promotion:q.promotion,discount:CALENDAR_DISCOUNT}:{}),...(!env.OWNER_ORDER&&env.ORDER_SHEET_SYNC_REQUIRED==='true'?{orderSheetExport:true}:{}),...(env.OWNER_ORDER?{ownerOrder:true}:{})});
 const receipt='wtg_'+body.reference;
 const inserted=await env.DB.prepare('INSERT OR IGNORE INTO orders(reference,receipt,details,amount,shipping,status,created_at) VALUES(?,?,?,?,?,?,?)').bind(body.reference,receipt,packed,q.amount,q.shipping,'creating',new Date().toISOString()).run();
 if(inserted.meta?.changes!==1)fail('Order creation in progress. Please check your order status.',409);
 const order=await razor(env,'orders',{amount:q.amount,currency:'INR',receipt,partial_payment:false,notes:{store:'WTG',reference:body.reference,items:body.items.map(i=>i.id+':'+i.quantity).join(','),...(env.OWNER_ORDER?{purpose:'PRIVATE_OWNER_ORDER'}:{})}});
 if(!orderRe.test(order.id)||order.amount!==q.amount||order.currency!=='INR'||order.receipt!==receipt)fail('Unexpected payment order response.',502);
 await env.DB.prepare('UPDATE orders SET razorpay_order_id=?,status=? WHERE reference=?').bind(order.id,'created',body.reference).run();
 return details(env,await getByRef(env,body.reference));
}
const getCod=(env,ref)=>env.DB.prepare('SELECT * FROM cod_orders WHERE reference = ?').bind(ref).first();
function codResult(r){return {reference:r.reference,status:r.status,method:'cod',amount:r.amount,shipping:r.shipping,items:JSON.parse(r.details).items,verified:false}}
async function makeCod(env,b){
 if(!refRe.test(b.reference||''))fail('Invalid order reference.');
 const cfg=config(env); if(!cfg.cod)fail('Cash on delivery is not open.',503);
 const q=quote(env,b.items);
 if(!q.physical||b.items.some(i=>i.id==='little-reset')||(cfg.codBasis==='subtotal'?q.subtotal:q.amount)>=cfg.codLimit)fail('COD is available only for eligible physical orders below ₹300.',400);
 if(b.amount!==q.amount)fail('Price changed; review your total.',409);
 const c=contact(b.contact,true,env),packed=JSON.stringify({items:b.items.map(i=>({id:i.id,quantity:i.quantity})),contact:c});
 const existing=await getCod(env,b.reference);
 if(existing){if(existing.details!==packed||existing.amount!==q.amount)fail('Order details changed.',409);return codResult(existing);}
 await env.DB.prepare('INSERT OR IGNORE INTO cod_orders(reference,details,amount,shipping,status,created_at) VALUES(?,?,?,?,?,?)').bind(b.reference,packed,q.amount,q.shipping,'cod_pending',new Date().toISOString()).run();
 const saved=await getCod(env,b.reference);
 if(!saved||saved.details!==packed||saved.amount!==q.amount)fail('Order could not be recorded.',409);
 return codResult(saved);
}
async function limitCheckout(request,env){
 const ip=request.headers.get('CF-Connecting-IP')||'unknown';
 const salt=env.RAZORPAY_WEBHOOK_SECRET||env.RAZORPAY_KEY_SECRET;
 if(!salt)fail('Checkout security not configured.',503);
 const bytes=await crypto.subtle.digest('SHA-256',encoder.encode(salt+'|'+ip));
 const hash=Array.from(new Uint8Array(bytes),x=>x.toString(16).padStart(2,'0')).join('');
 const bucket=Math.floor(Date.now()/600000);
 const row=await env.DB.prepare('INSERT INTO checkout_limits(ip_hash,bucket,count) VALUES(?,?,1) ON CONFLICT(ip_hash,bucket) DO UPDATE SET count=count+1 RETURNING count').bind(hash,bucket).first();
 if(!row||row.count>15)fail('Too many checkout attempts. Please wait ten minutes.',429);
 await env.DB.prepare('DELETE FROM checkout_limits WHERE bucket < ?').bind(bucket-144).run();
}
async function digitalExists(env){
 if(env.DIGITAL_KV)return !!(await env.DIGITAL_KV.get('little-reset.zip',{type:'arrayBuffer'}));
 if(env.DIGITAL_FILES)return !!(await env.DIGITAL_FILES.head('little-reset.zip'));
 return false;
}
// A scoped signed server-to-server append, with deduplication by order reference in the sheet.
async function syncPaidOrder(env,r){
 if(!sheetReady(env))return env.ORDER_SHEET_SYNC_REQUIRED!=='true';
 if(!r||r.status!=='paid')return false;
 const d=JSON.parse(r.details);if(d.ownerOrder||d.orderSheetExport!==true)return true;
 const existing=await env.DB.prepare('SELECT reference FROM order_sheet_exports WHERE reference=?').bind(r.reference).first();if(existing)return true;
 try{
  const payload=JSON.stringify({reference:r.reference,paidAt:r.paid_at,method:'Razorpay',status:'Paid',paymentId:r.payment_id,items:d.items,amount:r.amount,shipping:r.shipping,discount:d.discount||0,contact:d.contact});
  const timestamp=String(Date.now()),key=await crypto.subtle.importKey('raw',encoder.encode(env.ORDER_SHEET_HMAC_SECRET),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const signature=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode(timestamp+'\n'+payload))),b=>b.toString(16).padStart(2,'0')).join('');
  const response=await fetch(env.ORDER_SHEET_WEBHOOK_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({timestamp,payload,signature}),signal:AbortSignal.timeout(12000)});
  if(!response.ok)return false;
  const result=await response.json();if(result.ok!==true||result.reference!==r.reference)return false;
  await env.DB.prepare('INSERT OR IGNORE INTO order_sheet_exports(reference,synced_at) VALUES (?,?)').bind(r.reference,new Date().toISOString()).run();return true;
 }catch{return false}
}
async function retrySheetExports(env){
 if(!sheetReady(env)||!env.DB)return;
 const rows=await env.DB.prepare("SELECT o.* FROM orders o LEFT JOIN order_sheet_exports e ON e.reference=o.reference WHERE o.status='paid' AND e.reference IS NULL AND COALESCE(json_extract(o.details,'$.ownerOrder'),0)<>1 AND json_extract(o.details,'$.orderSheetExport')=1 ORDER BY o.paid_at LIMIT 20").bind().all();
 for(const r of rows.results||[])await syncPaidOrder(env,r);
}
async function reconcile(env,r,paymentId){
 if(!payRe.test(paymentId))fail('Invalid payment.');
 const [order,payment]=await Promise.all([razor(env,'orders/'+r.razorpay_order_id),razor(env,'payments/'+paymentId)]);
 if(order.id!==r.razorpay_order_id||order.amount!==r.amount||order.currency!=='INR'||order.receipt!==r.receipt||
 payment.id!==paymentId||payment.order_id!==r.razorpay_order_id||payment.amount!==r.amount||payment.currency!=='INR')fail('Payment does not match order.',409);
 if(order.status!=='paid'||order.amount_paid!==r.amount||payment.status!=='captured'||(payment.amount_refunded||0)!==0)return {reference:r.reference,status:'pending',verified:false};
 await env.DB.prepare("UPDATE orders SET status='paid',payment_id=?,paid_at=COALESCE(paid_at,?) WHERE reference=? AND (payment_id IS NULL OR payment_id=?)").bind(paymentId,new Date().toISOString(),r.reference,paymentId).run();
 const saved=await getByRef(env,r.reference);
 if(saved.status!=='paid'||saved.payment_id!==paymentId)fail('Payment reconciliation conflict.',409);
 const sheetSynced=await syncPaidOrder(env,saved).catch(()=>false);
 return {reference:r.reference,status:'paid',verified:true,amount:r.amount,paymentId,sheetSynced,items:JSON.parse(r.details).items,digitalDownload:env.DIGITAL_DELIVERY_MODE==='download'&&JSON.parse(r.details).items.some(i=>i.id==='little-reset')};
}
async function verifyCheckout(env,b){
 if(!refRe.test(b.reference||'')||!orderRe.test(b.razorpay_order_id||'')||!payRe.test(b.razorpay_payment_id||''))fail('Invalid confirmation.');
 const r=await getByRef(env,b.reference);
 if(!r||r.razorpay_order_id!==b.razorpay_order_id)fail('Order not found.',404);
 if(!await validMac(env.RAZORPAY_KEY_SECRET,r.razorpay_order_id+'|'+b.razorpay_payment_id,b.razorpay_signature))fail('Payment signature invalid.',403);
 return reconcile(env,r,b.razorpay_payment_id);
}
async function webhook(request,env){
 if(request.method!=='POST')return json({error:'Method not allowed.'},405);
 if(!env.DB||!env.RAZORPAY_WEBHOOK_SECRET||!env.RAZORPAY_KEY_SECRET||!/^rzp_live_/.test(env.RAZORPAY_KEY_ID||''))return json({error:'Webhook not configured.'},503);
 const raw=await request.arrayBuffer();
 if(raw.byteLength>262144)fail('Payload too large.',413);
 if(!await validMac(env.RAZORPAY_WEBHOOK_SECRET,raw,request.headers.get('X-Razorpay-Signature')))fail('Invalid webhook signature.',403);
 let b;try{b=JSON.parse(new TextDecoder().decode(raw))}catch{fail('Invalid event.')}
 if(b.event!=='payment.captured'&&b.event!=='order.paid')return json({received:true});
 const p=b.payload?.payment?.entity;
 if(!p||!orderRe.test(p.order_id||'')||!payRe.test(p.id||''))fail('Invalid event.');
 const r=await getByOrder(env,p.order_id);
 if(!r)return json({received:true});
 const result=await reconcile(env,r,p.id);
 if(!result.verified)fail('Capture not confirmed; retry event.',503);
 if(env.ORDER_SHEET_SYNC_REQUIRED==='true'&&!result.sheetSynced)fail('Order recorded; delivery-sheet sync pending. Retry event.',503);
 return json({received:true});
}
async function download(env,b){
 if(!refRe.test(b.reference||'')||!(env.DIGITAL_KV||env.DIGITAL_FILES)||env.DIGITAL_DELIVERY_MODE!=='download')fail('Download not available.',404);
 const r=await getByRef(env,b.reference);
 if(!r||r.status!=='paid'||!payRe.test(r.payment_id||'')||!JSON.parse(r.details).items.some(i=>i.id==='little-reset'))fail('Verified digital purchase required.',403);
 const p=await razor(env,'payments/'+r.payment_id);
 if(p.id!==r.payment_id||p.order_id!==r.razorpay_order_id||p.status!=='captured'||p.amount!==r.amount||p.currency!=='INR'||(p.amount_refunded||0)!==0)fail('Payment not eligible for download.',403);
 const content=env.DIGITAL_KV?await env.DIGITAL_KV.get('little-reset.zip',{type:'arrayBuffer'}):(await env.DIGITAL_FILES.get('little-reset.zip'))?.body;
 if(!content)fail('Digital file temporarily unavailable. Contact the store.',503);
 return new Response(content,{headers:{'Content-Type':'application/zip','Content-Disposition':'attachment; filename="The-Little-Reset-2027.zip"','Cache-Control':'private, no-store','Access-Control-Allow-Origin':ORIGIN,'Vary':'Origin'}});
}
// One-time private KV upload. Keep the route off after uploading.
const PRODUCT_SHA256='4756d772b9c2e78e947c4acb364c4d6aa01647356c6cbff824f1f97471bc07da';
async function uploadJournal(request,env){
 if(env.DIGITAL_UPLOAD_ENABLED!=='true'||!env.DIGITAL_KV||typeof env.DIGITAL_UPLOAD_TOKEN!=='string'||env.DIGITAL_UPLOAD_TOKEN.length<32)return new Response('Upload disabled.',{status:404});
 if(request.method==='GET')return new Response(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Private product upload</title><style>body{font:16px system-ui;max-width:550px;padding:24px;margin:30px auto;color:#37202a;background:#fffaf7}label{display:block;margin:16px 0}input,button{font:inherit}button{background:#76293e;color:white;border:0;padding:12px 18px;border-radius:8px}#result{white-space:pre-wrap}</style><h1>Private journal upload</h1><p>Upload the original Little Reset ZIP. Only the store administrator can upload it.</p><form><label>One-time private upload token <input type="password" id="token" required minlength="32" autocomplete="off"></label><label>Original ZIP file <input id="file" type="file" accept=".zip,application/zip" required></label><button>Upload securely</button></form><p id="result" role="status"></p><script>const form=document.querySelector('form'),out=document.querySelector('#result');form.onsubmit=async e=>{e.preventDefault();const file=document.querySelector('#file').files[0],token=document.querySelector('#token');out.textContent='Uploading…';try{const r=await fetch(location.pathname,{method:'POST',headers:{'Content-Type':'application/zip','X-Upload-Token':token.value},body:file});out.textContent=await r.text();if(r.ok){token.value='';form.hidden=true}}catch{out.textContent='Upload failed.'}};</script>`,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"}});
 if(request.method!=='POST')return new Response('Method not allowed.',{status:405});
 const provided=request.headers.get('X-Upload-Token')||'';
 if(provided.length>512)return new Response('Unauthorized.',{status:403});
 const a=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(provided))),b=new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(env.DIGITAL_UPLOAD_TOKEN)));
 let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];
 if(diff)return new Response('Unauthorized.',{status:403});
 if(!request.headers.get('Content-Type')?.startsWith('application/zip'))return new Response('ZIP required.',{status:415});
 const length=Number(request.headers.get('Content-Length')||0);if(length>5000000)return new Response('File too large.',{status:413});
 const bytes=await request.arrayBuffer();
 if(bytes.byteLength!==4410536)return new Response('Please select the exact original 4.4 MB journal ZIP.',{status:400});
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==PRODUCT_SHA256)return new Response('This is not the verified journal file.',{status:400});
 await env.DIGITAL_KV.put('little-reset.zip',bytes);
 return new Response('Journal uploaded securely. Disable DIGITAL_UPLOAD_ENABLED now.',{headers:{'Cache-Control':'no-store'}});
}

/* Private production verification: never enables public checkout. Owner token is a separate
   expiring Cloudflare secret, not a Razorpay credential. Only genuine, fulfilable orders should be paid. */
const OWNER_ITEMS = Object.freeze([
 {id:'calendar',name:'2027 — The Year I Become Her',price:14900,sku:'WTG-001',kind:'Physical desk calendar',img:'calendar-cover.webp'},
 {id:'futures',name:'Twelve Little Futures – 2027',price:29900,sku:'WTG-002',kind:'Physical envelope set',img:'futures-original-cover.webp'},
 {id:'little-reset',name:'The Little Reset – 2027',price:4900,sku:'WTG-003',kind:'Digital journal',img:'little-reset-cover.webp'}
]);
const OWNER_SHIPPING=5000;
const OWNER_HOST='https://what-to-gift-payments-live.prajumane114.workers.dev';
const ownerReady=env=>env.LIVE_CHECKOUT_ENABLED!=='true'&&typeof env.OWNER_CHECKOUT_TOKEN==='string'&&/^[a-f0-9]{40}$/.test(env.OWNER_CHECKOUT_TOKEN)&&Number.isFinite(Date.parse(env.OWNER_CHECKOUT_EXPIRES_AT||''))&&Date.parse(env.OWNER_CHECKOUT_EXPIRES_AT)>Date.now()&&!!env.DB&&/^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID||'')&&!!env.RAZORPAY_KEY_SECRET&&!!env.RAZORPAY_WEBHOOK_SECRET;
async function ownerAuth(req,env){
 const supplied=req.headers.get('X-Owner-Checkout')||'';
 if(!/^[a-f0-9]{40}$/.test(supplied)||!ownerReady(env))return false;
 const [a,b]=await Promise.all([crypto.subtle.digest('SHA-256',encoder.encode(supplied)),crypto.subtle.digest('SHA-256',encoder.encode(env.OWNER_CHECKOUT_TOKEN))]);
 let diff=0;const aa=new Uint8Array(a),bb=new Uint8Array(b);for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];return diff===0;
}
function ownerEnv(env){return {...env,LIVE_CHECKOUT_ENABLED:'true',STORE_ORIGIN:OWNER_HOST,COD_ENABLED:'false',PHYSICAL_FULFILMENT_ENABLED:'true',SHIPPING_FEE_PAISE:String(OWNER_SHIPPING),PHYSICAL_DELIVERY_LABEL:'Private owner order; manually arrange delivery before completing payment.',DIGITAL_FULFILMENT_ENABLED:'true',DIGITAL_DELIVERY_MODE:'manual',DIGITAL_DELIVERY_LABEL:'Private owner order; digital file to be manually delivered.',OWNER_ORDER:true};}
const OWNER_HTML = "<!doctype html>\n<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>Private live checkout | What to Gift?</title>\n<style>:root{--wine:#910b16;--cream:#fdf5e5;--ink:#382323;--line:#e7d4c4;--muted:#715954}*{box-sizing:border-box}body{margin:0;background:var(--cream);color:var(--ink);font:15px/1.55 system-ui,Arial,sans-serif}header{background:var(--wine);color:white;padding:12px 20px;font-weight:700;text-align:center}main{max-width:1000px;margin:0 auto;padding:25px 18px 45px}h1,h2,h3{color:var(--wine);line-height:1.2;margin:8px 0 12px}h1{font-size:clamp(32px,5vw,48px);letter-spacing:-.04em}p{margin:8px 0 16px}.note{color:var(--muted)}.warning{border:1px solid #ddbaaa;background:#f4dfd7;padding:14px;border-radius:8px;margin-bottom:20px}.cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:15px;margin:20px 0}.product{border:1px solid var(--line);border-radius:12px;padding:15px;background:#fffaf4;display:flex;flex-direction:column}.product img{width:100%;height:166px;background:#f3e3d3;object-fit:contain;border-radius:8px}.product h3{font-size:20px}.product p{margin:0 0 12px}.product label{margin-top:auto}.price{font-weight:700;font-size:23px;color:var(--wine)}.panel{border:1px solid var(--line);border-radius:12px;padding:20px;margin:18px 0;background:#fffaf4}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}label{display:flex;flex-direction:column;gap:5px;font-weight:600}label.check{display:flex;flex-direction:row;align-items:flex-start;gap:10px}label.check input{width:auto;margin-top:4px}input,select,button{font:inherit}input:not([type=checkbox]),select{width:100%;border:1px solid #cdb3a7;border-radius:6px;padding:11px;background:white;color:var(--ink)}input:focus,button:focus{outline:2px solid var(--wine);outline-offset:2px}button{cursor:pointer;border:0;background:var(--wine);color:#fff;border-radius:6px;padding:12px 16px;font-weight:700}button:disabled{opacity:.55;cursor:not-allowed}.line{display:flex;justify-content:space-between;gap:10px;margin:9px 0}.total{border-top:1px solid var(--line);padding-top:12px;font-size:21px;color:var(--wine);font-weight:700}a{color:var(--wine);text-decoration:underline}footer{border-top:1px solid var(--line);padding:18px;font-size:12px;text-align:center}.status{white-space:pre-wrap;padding:10px 0;font-weight:600}.wide{grid-column:1/-1}[hidden]{display:none!important}@media(max-width:700px){.cards{grid-template-columns:1fr}.product{display:grid;grid-template-columns:110px 1fr;gap:10px}.product img{grid-row:span 4;height:115px}.product h3{margin:0}.product label{grid-column:2}.grid{grid-template-columns:1fr}.wide{grid-column:auto}}</style></head>\n<body><header>PRIVATE OWNER ACCESS · REAL LIVE PAYMENTS</header><main><h1>What to Gift?</h1><p class=\"note\">The first three products · owner-only checkout verification</p>\n<div class=\"warning\"><b>This is not the sandbox.</b> Payment uses real money and is settled to the existing Razorpay bank account. Only complete a genuine purchase you can fulfil; do not use this to transfer funds to yourself. Public checkout is closed. No automatic dispatch, email or digital delivery. For simulated payments only, use the separate <a href=\"https://what-to-gift-payments-testcopy.prajumane114.workers.dev/sandbox\">test sandbox</a>.</div>\n<div class=\"cards\" id=\"products\">\n<article class=\"product\"><img src=\"https://shopwhattogift.in/assets/calendar-cover.webp\" alt=\"The Year I Become Her desk calendar\"><h3>2027 — The Year I Become Her</h3><p class=\"note\">Physical calendar · WTG-001</p><p class=\"price\">₹149</p><label class=\"check\"><input type=\"checkbox\" data-item=\"calendar\"> Add calendar</label></article>\n<article class=\"product\"><img src=\"https://shopwhattogift.in/assets/futures-original-cover.webp\" alt=\"Twelve Little Futures 2027\"><h3>Twelve Little Futures</h3><p class=\"note\">Physical envelope set · WTG-002</p><p class=\"price\">₹299</p><label class=\"check\"><input type=\"checkbox\" data-item=\"futures\"> Add envelopes</label></article>\n<article class=\"product\"><img src=\"https://shopwhattogift.in/assets/little-reset-cover.webp\" alt=\"The Little Reset digital journal\"><h3>The Little Reset</h3><p class=\"note\">Digital journal · WTG-003</p><p class=\"price\">₹49</p><label class=\"check\"><input type=\"checkbox\" data-item=\"little-reset\"> Add digital journal</label></article></div>\n<section class=\"panel\"><h2>Order summary</h2><div id=\"breakdown\"></div><div class=\"line\"><span>Shipping (per physical order)</span><b id=\"shipping\">₹0</b></div><div class=\"line total\"><span>Total payable</span><span id=\"total\">₹0</span></div></section>\n<section class=\"panel\" id=\"unlock\"><h2>Unlock private checkout</h2><form id=\"accessForm\"><label>Owner access code <input type=\"password\" id=\"ownerCode\" required minlength=\"40\" maxlength=\"40\" autocomplete=\"off\" placeholder=\"Enter the private 40-character code\"></label><p><button type=\"submit\" id=\"unlockButton\">Unlock checkout</button></p></form></section>\n<section class=\"panel\" id=\"checkout\" hidden><h2>Contact and order details</h2><p class=\"note\">Enter accurate information. Contact and delivery details are stored privately to process the order. Real payment credentials are entered only in Razorpay.</p><form id=\"checkoutForm\"><div class=\"grid\"><label class=\"wide\">Full name <input name=\"buyerName\" required maxlength=\"100\" autocomplete=\"name\"></label><label>Email <input name=\"buyerEmail\" required type=\"email\" maxlength=\"150\" autocomplete=\"email\"></label><label>Indian mobile number <input name=\"buyerPhone\" required type=\"tel\" pattern=\"[6-9][0-9]{9}\" maxlength=\"10\" autocomplete=\"tel-national\"></label></div><fieldset id=\"shippingFields\" hidden disabled style=\"border:0;padding:18px 0\"><legend>Physical delivery details — Maharashtra only while GST registration is pending</legend><div class=\"grid\"><label class=\"wide\">Recipient name <input name=\"recipientName\" required maxlength=\"100\"></label><label class=\"wide\">Delivery address <input name=\"addressLine1\" required maxlength=\"180\"></label><label>City <input name=\"deliveryCity\" required maxlength=\"80\"></label><label>State <input name=\"deliveryState\" value=\"Maharashtra\" readonly></label><label>PIN code <input name=\"deliveryPin\" required pattern=\"[1-9][0-9]{5}\" maxlength=\"6\" inputmode=\"numeric\"></label></div></fieldset><label>Order updates <select name=\"updatePreference\"><option value=\"email\">Email</option><option value=\"whatsapp\">WhatsApp</option><option value=\"both\">Both</option></select></label><p><label class=\"check\"><input type=\"checkbox\" name=\"confirmation\" required> I understand this is a real payment for an actual product, I can fulfil this order manually, and I confirm these details and the displayed total.</label></p><button id=\"pay\" type=\"submit\" disabled>Pay with Razorpay</button></form><button type=\"button\" id=\"check\" hidden>Check existing order status / retry</button></section><p id=\"status\" class=\"status\" role=\"status\" aria-live=\"polite\"></p><p><a href=\"https://shopwhattogift.in/\">Back to What to Gift?</a></p></main>\n<footer><a href=\"https://shopwhattogift.in/privacy-policy.html\">Privacy Policy</a> · <a href=\"https://shopwhattogift.in/terms-and-conditions.html\">Terms</a> · <a href=\"https://shopwhattogift.in/shipping-policy.html\">Shipping</a> · <a href=\"https://shopwhattogift.in/refund-policy.html\">Returns & refunds</a> · <a href=\"mailto:connect.thegiftingstore@gmail.com\">Contact us</a><p>MSME Registered Enterprise · Proudly woman-owned · Made in India</p></footer>\n<script>\n(()=>{'use strict';\nconst catalog={calendar:{name:'2027 — The Year I Become Her',amount:14900},futures:{name:'Twelve Little Futures',amount:29900},'little-reset':{name:'The Little Reset',amount:4900}};\nconst by=id=>document.getElementById(id),boxes=[...document.querySelectorAll('[data-item]')],money=n=>'₹'+(n/100).toFixed(2),status=by('status');\nlet token='',busy=false,pending=null,orderCtx=null,sdk=null;\ntry{pending=sessionStorage.getItem('wtg-owner-ref');orderCtx=JSON.parse(sessionStorage.getItem('wtg-owner-order')||'null')}catch{}\nif(!/^[a-f0-9]{32}$/.test(pending||'')){pending=null;orderCtx=null}\nif(!orderCtx||orderCtx.reference!==pending||!/^rzp_live_/.test(orderCtx.keyId||'')||!/^order_/.test(orderCtx.orderId||''))orderCtx=null;\nfunction items(){return boxes.filter(b=>b.checked).map(b=>({id:b.dataset.item,quantity:1}))}\nfunction quote(){const list=items(),physical=list.some(i=>i.id!=='little-reset'),shipping=physical?5000:0;return {items:list,physical,shipping,amount:list.reduce((n,i)=>n+catalog[i.id].amount,shipping)}}\nfunction note(s){status.textContent=s}\nfunction render(){const q=quote();by('breakdown').replaceChildren();for(const x of q.items){const row=document.createElement('div'),left=document.createElement('span'),right=document.createElement('b');row.className='line';left.textContent=catalog[x.id].name;right.textContent=money(catalog[x.id].amount);row.append(left,right);by('breakdown').append(row)}by('shipping').textContent=money(q.shipping);by('total').textContent=money(q.amount);by('shippingFields').hidden=!q.physical;by('shippingFields').disabled=!q.physical;boxes.forEach(x=>x.disabled=busy||!!pending);by('pay').disabled=busy||!!pending||!token||!q.items.length;by('pay').textContent='Pay '+money(q.amount)+' via Razorpay';by('checkoutForm').hidden=!!pending;by('check').hidden=!pending;by('check').disabled=busy;by('unlockButton').disabled=busy;}\nfunction save(ref,ctx){pending=ref;orderCtx=ctx||null;try{if(ref)sessionStorage.setItem('wtg-owner-ref',ref);else sessionStorage.removeItem('wtg-owner-ref');if(ctx)sessionStorage.setItem('wtg-owner-order',JSON.stringify(ctx));else sessionStorage.removeItem('wtg-owner-order')}catch{}}\nasync function post(path,body,code=token){const r=await fetch('/owner/'+path,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json','X-Owner-Checkout':code},body:JSON.stringify(body)});let d;try{d=await r.json()}catch{throw Error('Checkout unavailable.')}if(!r.ok)throw Object.assign(Error(d.error||'Checkout unavailable.'),{status:r.status});return d}\nfunction load(){if(window.Razorpay)return Promise.resolve();if(!sdk)sdk=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>window.Razorpay?resolve():reject(Error('Razorpay unavailable'));s.onerror=()=>reject(Error('Razorpay unavailable'));document.head.append(s)}).catch(e=>{sdk=null;throw e});return sdk}\nfunction paid(d){note('LIVE PAYMENT VERIFIED — '+money(d.amount)+'\\nPayment ID: '+d.paymentId+'\\nOrder reference: '+d.reference+'\\nSaved to the private order database. Arrange manual fulfilment or reconcile/refund as appropriate.');save(null,null);boxes.forEach(x=>x.checked=false);busy=false;render()}\nfunction openPayment(o,contact={}){let handled=false;busy=true;render();note('Opening LIVE Razorpay Checkout…');const rz=new Razorpay({key:o.keyId,amount:o.amount,currency:'INR',order_id:o.orderId,name:'What to Gift? | The Gifting Store',description:'Private owner order '+o.reference,prefill:contact,theme:{color:'#910b16'},handler:async p=>{handled=true;note('Verifying real payment…');try{const d=await post('verify',{reference:o.reference,...p});if(d.verified&&d.status==='paid')paid(d);else note('Payment not yet captured. Check this existing order; do not pay twice.')}catch(e){note(e.message+' — check the existing order before paying again.')}finally{busy=false;render()}},modal:{ondismiss:()=>{if(!handled){busy=false;note('Checkout closed. Check existing order status before paying again.');render()}}}});rz.on('payment.failed',()=>note('Payment interrupted. Retry in Razorpay or check the existing order after closing.'));rz.open()}\nby('accessForm').addEventListener('submit',async e=>{e.preventDefault();if(busy)return;const candidate=by('ownerCode').value.trim();busy=true;render();note('Checking live credentials and private access…');try{const c=await post('config',{},candidate);if(!c.ready||c.shippingFee!==5000)throw Error('Live checkout configuration not ready.');token=candidate;by('ownerCode').value='';by('unlock').hidden=true;by('checkout').hidden=false;note('Private live checkout unlocked. Your public store is still paused.')}catch(e){note(e.message)}finally{busy=false;render()}});\nby('checkoutForm').addEventListener('submit',async e=>{e.preventDefault();if(busy||pending||!token||!e.target.reportValidity())return;const q=quote(),contact=Object.fromEntries(new FormData(e.target));if(!q.items.length||contact.confirmation!=='on')return;delete contact.confirmation;contact.personalisation='';const ref=crypto.randomUUID().replaceAll('-','');busy=true;render();note('Creating a real Razorpay order for '+money(q.amount)+'…');try{await load();save(ref,null);const o=await post('orders',{reference:ref,items:q.items,amount:q.amount,contact});if(o.reference!==ref||o.amount!==q.amount||o.currency!=='INR'||!/^rzp_live_/.test(o.keyId||'')||!/^order_/.test(o.orderId||'')||o.status!=='created')throw Error('Order details could not be verified.');save(ref,o);openPayment(o,{name:contact.buyerName,email:contact.buyerEmail,contact:contact.buyerPhone});}catch(e){if([400,403,415,429,503].includes(e.status))save(null,null);busy=false;render();note(e.message+(pending?' — check existing order '+pending+' before retrying.':''))}});\nby('check').addEventListener('click',async()=>{if(!pending||busy)return;busy=true;render();let reopened=false;try{const d=await post('status',{reference:pending});if(d.verified&&d.status==='paid')paid(d);else if(d.status==='created'&&orderCtx){await load();openPayment(orderCtx);reopened=true;return}else note('Order '+pending+' is not confirmed paid. Contact the store before making another payment.');}catch(e){note(e.message)}finally{if(!reopened){busy=false;render()}}});\nboxes.forEach(x=>x.addEventListener('change',render));render();\n})();\n</script></body></html>";
async function ownerRequest(request,env,url){
 const path=url.pathname;
 if(url.origin!==OWNER_HOST)return json({error:'Not found.'},404);
 if(path==='/owner-checkout'&&request.method==='GET')return new Response(OWNER_HTML,{headers:{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}});
 if(!['/owner/config','/owner/orders','/owner/verify','/owner/status'].includes(path)||request.method!=='POST')return json({error:'Not found.'},404);
 if(request.headers.get('Origin')!==OWNER_HOST||!await ownerAuth(request,env))return json({error:'Private checkout access denied or expired.'},403);
 const oe=ownerEnv(env);
 if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail('JSON required.',415);
 const raw=await request.text();if(raw.length>8192)fail('Request too large.',413);
 let b;try{b=JSON.parse(raw)}catch{fail('Invalid JSON.')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid request.');
 if(path==='/owner/config'){await razor(oe,'orders?count=1');return json({ready:true,products:OWNER_ITEMS.map(x=>x.id),shippingFee:OWNER_SHIPPING,live:true});}
 if(path==='/owner/orders'){
  if(!Array.isArray(b.items)||b.items.length<1||b.items.length>3||b.items.some(x=>!x||x.quantity!==1))fail('Only one unit per product is available for the private owner checkout.');
  if(b.items.some(x=>x.id!=='little-reset')&&b.contact?.deliveryState!=='Maharashtra')fail('Private physical checkout is limited to Maharashtra.');
  await limitCheckout(request,oe);return json(await makeOrder(oe,b));
 }
 if(!refRe.test(b.reference||''))fail('Invalid order reference.');
 const row=await getByRef(oe,b.reference);
 if(!row||JSON.parse(row.details).ownerOrder!==true)fail('Owner order not found.',404);
 if(path==='/owner/verify')return json(await verifyCheckout(oe,b));
 return json({reference:row.reference,status:row.status,verified:row.status==='paid',amount:row.amount,paymentId:row.payment_id||null});
}

async function handleRequest(request,env){
 try{
  const url=new URL(request.url),path=url.pathname;
  if(path==='/owner-checkout'||path.startsWith('/owner/'))return await ownerRequest(request,env,url);
  if(path==='/webhook')return await webhook(request,env);
  if(path==='/admin/upload-journal')return await uploadJournal(request,env);
  if(request.headers.get('Origin')!==(storeOrigin(env)||ORIGIN))return json({error:'Origin not allowed.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:json({}).headers});
  if(path==='/config'&&request.method==='GET')return json(await publicConfig(env));
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  if(!['/orders','/verify','/status','/download','/cod'].includes(path))return json({error:'Not found.'},404);
  if(!env.DB)return json({error:'Order database not configured.'},503);
  if(['/orders','/verify','/download'].includes(path)&&(!/^rzp_live_/.test(env.RAZORPAY_KEY_ID||'')||!env.RAZORPAY_KEY_SECRET))return json({error:'Live checkout not configured.'},503);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail('JSON required.',415);
  const raw=await request.text();if(raw.length>8192)fail('Request too large.',413);
  let b;try{b=JSON.parse(raw)}catch{fail('Invalid JSON.')}
  if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid request.');
  if(path==='/orders'||path==='/cod'){const cfg=await publicConfig(env);if(!cfg.enabled){const existing=refRe.test(b.reference||'')&&(path==='/orders'?await getByRef(env,b.reference):await getCod(env,b.reference));if(!existing)return json({error:'Pre-order checkout is not open or capacity is not available.'},503)}await limitCheckout(request,env);return json(path==='/orders'?await makeOrder(env,b):await makeCod(env,b));}
  if(path==='/verify')return json(await verifyCheckout(env,b));
  if(path==='/download')return await download(env,b);
  if(!refRe.test(b.reference||''))fail('Invalid order reference.');
  const r=await getByRef(env,b.reference);if(!r){const cod=await getCod(env,b.reference);if(!cod)fail('Order not found.',404);return json(codResult(cod));}
  if(r.status==='paid')await syncPaidOrder(env,r).catch(()=>false);
  return json({reference:r.reference,status:r.status,verified:r.status==='paid',amount:r.amount,paymentId:r.payment_id||null,...(r.status==='paid'?{items:JSON.parse(r.details).items,digitalDownload:env.DIGITAL_DELIVERY_MODE==='download'&&JSON.parse(r.details).items.some(i=>i.id==='little-reset')}: {})});
 }catch(e){if(String(e?.message||'').includes('WTG_OFFER_SLOTS_HELD'))return json({error:'The remaining New Year offer slots are held. Refresh availability and review your total.'},409);if(String(e?.message||'').includes('WTG_CAPACITY_EXCEEDED'))return json({error:'Not enough pre-order capacity for the selected quantity. Please review availability or sign up for updates.'},409);return json({error:e.status?e.message:'Checkout temporarily unavailable.'},e.status||500)}
}
export default {async scheduled(_event,env,ctx){ctx.waitUntil(retrySheetExports(env))},async fetch(request,env){
 const response=await handleRequest(request,env);const headers=new Headers(response.headers);headers.delete('Access-Control-Allow-Origin');
 const allowed=storeOrigin(env)||ORIGIN;if(request.headers.get('Origin')===allowed)headers.set('Access-Control-Allow-Origin',allowed);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}};
