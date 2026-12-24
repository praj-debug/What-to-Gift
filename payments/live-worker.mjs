// Production checkout candidate. Disabled unless all live runtime configuration is present.
// Never commit API credentials; keep them in Cloudflare Worker Secrets.
const ORIGIN = 'https://praj-debug.github.io'; // preview only
function storeOrigin(env){try{const u=new URL(env.STORE_ORIGIN||'');if(u.protocol==='https:'&&u.pathname==='/'&&!u.search&&!u.hash&&!u.username&&!u.password&&!u.hostname.endsWith('.github.io'))return u.origin}catch{}return null;}
const CATALOG = Object.freeze({calendar:14900,futures:29900,'little-reset':4900});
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
 const ready=env.LIVE_CHECKOUT_ENABLED==='true'&&!!env.DB&&!!storeOrigin(env);
 const online=ready&&/^rzp_live_[A-Za-z0-9]+$/.test(env.RAZORPAY_KEY_ID||'')&&!!env.RAZORPAY_KEY_SECRET&&!!env.RAZORPAY_WEBHOOK_SECRET;
 const cod=ready&&physical&&env.COD_ENABLED==='true';
 const codBasis=env.COD_LIMIT_BASIS==='subtotal'?'subtotal':'total';
 const products=Object.keys(CATALOG).filter(id=>id==='little-reset'?online&&digital:(online||cod)&&physical);
 return {enabled:products.length>0,online,cod,codLimit:30000,codBasis,products,shippingFee:physical?fee:null,digitalDelivery:digital?env.DIGITAL_DELIVERY_LABEL.trim():null,digitalMode:digital?env.DIGITAL_DELIVERY_MODE:null,physicalDelivery:physical?env.PHYSICAL_DELIVERY_LABEL.trim():null};
}
function quote(env,items){
 const cfg=config(env);
 if(!cfg.enabled)fail('Live checkout is not open.',503);
 if(!Array.isArray(items)||!items.length||items.length>3)fail('Select available products.');
 const seen=new Set();let subtotal=0,physical=false;
 for(const i of items){
  if(!i||!cfg.products.includes(i.id)||seen.has(i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)fail('Product or quantity unavailable.');
  if(i.id==='little-reset'&&i.quantity!==1)fail('Digital download is limited to one per order.');
  seen.add(i.id);subtotal+=CATALOG[i.id]*i.quantity;physical ||= i.id!=='little-reset';
 }
 const shipping=physical?cfg.shippingFee:0;
 return {subtotal,shipping,amount:subtotal+shipping,physical};
}
function contact(body,physical){
 if(!body||typeof body!=='object')fail('Contact details required.');
 const field=(id,n,required=true)=>{const v=typeof body[id]==='string'?body[id].trim():'';if((required&&!v)||v.length>n)fail('Invalid '+id+'.');return v};
 const c={buyerName:field('buyerName',100),buyerEmail:field('buyerEmail',150),buyerPhone:field('buyerPhone',10),personalisation:field('personalisation',500,false),updatePreference:field('updatePreference',10)};
 if(!['email','whatsapp','both'].includes(c.updatePreference))fail('Select your preferred order update channel.');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(c.buyerEmail)||!(/^[6-9]\d{9}$/).test(c.buyerPhone))fail('Enter valid email and Indian mobile.');
 if(physical){Object.assign(c,{recipientName:field('recipientName',100),addressLine1:field('addressLine1',180),addressLine2:field('addressLine2',180,false),deliveryCity:field('deliveryCity',80),deliveryState:field('deliveryState',80),deliveryPin:field('deliveryPin',6),deliveryNote:field('deliveryNote',250,false),deliveryCountry:'India'});if(!/^[1-9]\d{5}$/.test(c.deliveryPin))fail('Invalid delivery PIN.');}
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
 const q=quote(env,body.items),c=contact(body.contact,q.physical);
 if(body.items.some(i=>i.id==='little-reset')&&env.DIGITAL_DELIVERY_MODE==='download'&&!(await digitalExists(env)))fail('Digital file temporarily unavailable.',503);
 if(body.amount!==q.amount)fail('Price changed; review your total before paying.',409);
 const packed=JSON.stringify({items:body.items.map(i=>({id:i.id,quantity:i.quantity})),contact:c});
 const previous=await getByRef(env,body.reference);
 if(previous){
  if(previous.details!==packed||previous.amount!==q.amount)fail('Order details changed; create a new checkout reference.',409);
  if(!previous.razorpay_order_id)fail('Order creation is pending. Contact the store before paying again.',409);
  return details(env,previous);
 }
 const receipt='wtg_'+body.reference;
 const inserted=await env.DB.prepare('INSERT OR IGNORE INTO orders(reference,receipt,details,amount,shipping,status,created_at) VALUES(?,?,?,?,?,?,?)').bind(body.reference,receipt,packed,q.amount,q.shipping,'creating',new Date().toISOString()).run();
 if(inserted.meta?.changes!==1)fail('Order creation in progress. Please check your order status.',409);
 const order=await razor(env,'orders',{amount:q.amount,currency:'INR',receipt,partial_payment:false,notes:{store:'WTG',reference:body.reference,items:body.items.map(i=>i.id+':'+i.quantity).join(',')}});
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
 const c=contact(b.contact,true),packed=JSON.stringify({items:b.items.map(i=>({id:i.id,quantity:i.quantity})),contact:c});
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
async function reconcile(env,r,paymentId){
 if(!payRe.test(paymentId))fail('Invalid payment.');
 const [order,payment]=await Promise.all([razor(env,'orders/'+r.razorpay_order_id),razor(env,'payments/'+paymentId)]);
 if(order.id!==r.razorpay_order_id||order.amount!==r.amount||order.currency!=='INR'||order.receipt!==r.receipt||
 payment.id!==paymentId||payment.order_id!==r.razorpay_order_id||payment.amount!==r.amount||payment.currency!=='INR')fail('Payment does not match order.',409);
 if(order.status!=='paid'||order.amount_paid!==r.amount||payment.status!=='captured'||(payment.amount_refunded||0)!==0)return {reference:r.reference,status:'pending',verified:false};
 await env.DB.prepare("UPDATE orders SET status='paid',payment_id=?,paid_at=COALESCE(paid_at,?) WHERE reference=? AND (payment_id IS NULL OR payment_id=?)").bind(paymentId,new Date().toISOString(),r.reference,paymentId).run();
 const saved=await getByRef(env,r.reference);
 if(saved.status!=='paid'||saved.payment_id!==paymentId)fail('Payment reconciliation conflict.',409);
 return {reference:r.reference,status:'paid',verified:true,amount:r.amount,paymentId,items:JSON.parse(r.details).items,digitalDownload:env.DIGITAL_DELIVERY_MODE==='download'&&JSON.parse(r.details).items.some(i=>i.id==='little-reset')};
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
async function handleRequest(request,env){
 try{
  const path=new URL(request.url).pathname;
  if(path==='/webhook')return await webhook(request,env);
  if(path==='/admin/upload-journal')return await uploadJournal(request,env);
  if(request.headers.get('Origin')!==(storeOrigin(env)||ORIGIN))return json({error:'Origin not allowed.'},403);
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:json({}).headers});
  if(path==='/config'&&request.method==='GET')return json(config(env));
  if(request.method!=='POST')return json({error:'Method not allowed.'},405);
  if(!['/orders','/verify','/status','/download','/cod'].includes(path))return json({error:'Not found.'},404);
  if(!env.DB)return json({error:'Order database not configured.'},503);
  if(['/orders','/verify','/download'].includes(path)&&(!/^rzp_live_/.test(env.RAZORPAY_KEY_ID||'')||!env.RAZORPAY_KEY_SECRET))return json({error:'Live checkout not configured.'},503);
  if(!request.headers.get('Content-Type')?.startsWith('application/json'))fail('JSON required.',415);
  const raw=await request.text();if(raw.length>8192)fail('Request too large.',413);
  let b;try{b=JSON.parse(raw)}catch{fail('Invalid JSON.')}
  if(!b||typeof b!=='object'||Array.isArray(b))fail('Invalid request.');
  if(path==='/orders'||path==='/cod'){await limitCheckout(request,env);return json(path==='/orders'?await makeOrder(env,b):await makeCod(env,b));}
  if(path==='/verify')return json(await verifyCheckout(env,b));
  if(path==='/download')return await download(env,b);
  if(!refRe.test(b.reference||''))fail('Invalid order reference.');
  const r=await getByRef(env,b.reference);if(!r){const cod=await getCod(env,b.reference);if(!cod)fail('Order not found.',404);return json(codResult(cod));}
  return json({reference:r.reference,status:r.status,verified:r.status==='paid',amount:r.amount,paymentId:r.payment_id||null,...(r.status==='paid'?{items:JSON.parse(r.details).items,digitalDownload:env.DIGITAL_DELIVERY_MODE==='download'&&JSON.parse(r.details).items.some(i=>i.id==='little-reset')}: {})});
 }catch(e){return json({error:e.status?e.message:'Checkout temporarily unavailable.'},e.status||500)}
}
export default {async fetch(request,env){
 const response=await handleRequest(request,env);const headers=new Headers(response.headers);headers.delete('Access-Control-Allow-Origin');
 const allowed=storeOrigin(env)||ORIGIN;if(request.headers.get('Origin')===allowed)headers.set('Access-Control-Allow-Origin',allowed);
 return new Response(response.body,{status:response.status,statusText:response.statusText,headers});
}};
