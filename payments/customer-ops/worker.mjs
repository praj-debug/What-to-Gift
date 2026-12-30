import {STORE,SENDER,STAGES,orderFromRow,publicOrder,emailContent,otpContent,emailKey,validRef,parseTracking,nextStage} from './core.mjs';
const enc=new TextEncoder(),now=()=>Date.now(),iso=()=>new Date().toISOString();
const hex=b=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
const rnd=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status})};
const validSecret=s=>typeof s==='string'&&s.length>=32;
const db=(env,sql,...args)=>env.DB.prepare(sql).bind(...args);
const query=async(env,sql,...args)=>(await db(env,sql,...args).all()).results||[];
const first=(env,sql,...args)=>db(env,sql,...args).first();
const run=(env,sql,...args)=>db(env,sql,...args).run();
async function mac(secret,value){const key=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',key,enc.encode(value)))}
async function sha(value){return hex(await crypto.subtle.digest('SHA-256',enc.encode(value)))}
async function constantEqual(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;const [x,y]=await Promise.all([sha(a),sha(b)]);let n=0;for(let i=0;i<x.length;i++)n|=x.charCodeAt(i)^y.charCodeAt(i);return n===0}
const authConfigured=e=>e.OPS_AUTH_ENABLED==='true'&&validSecret(e.OTP_HMAC_SECRET)&&emailConfigured(e);
const emailConfigured=e=>e.OPS_EMAIL_ENABLED==='true'&&!!e.GMAIL_CLIENT_ID&&!!e.GMAIL_CLIENT_SECRET&&!!e.GMAIL_REFRESH_TOKEN;
const shipConfigured=e=>e.OPS_SHIPROCKET_ENABLED==='true'&&!!e.SHIPROCKET_API_EMAIL&&!!e.SHIPROCKET_API_PASSWORD&&/^\d+$/.test(e.SHIPROCKET_CHANNEL_ID||'');
function sheetConfigured(e){try{const u=new URL(e.OPS_SHEET_URL||'');return u.protocol==='https:'&&u.hostname==='script.google.com'&&/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)&&!u.search&&!u.hash&&!u.username&&!u.password&&validSecret(e.OPS_SHEET_SECRET)}catch{return false}}
const siteOrigin=e=>e.STORE_ORIGIN===STORE?STORE:null;
function json(env,req,data,status=200){
 const headers={'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store','Vary':'Origin','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Content-Type, Authorization'};
 if(siteOrigin(env)&&req.headers.get('Origin')===siteOrigin(env))headers['Access-Control-Allow-Origin']=siteOrigin(env);
 return new Response(status===204?null:JSON.stringify(data),{status,headers});
}
function code6(){let v;do{v=crypto.getRandomValues(new Uint32Array(1))[0]}while(v>=4294000000);return String(v%1000000).padStart(6,'0')}
async function limit(env,key,windowMs,max){
 const bucket=Math.floor(now()/windowMs);
 const row=await first(env,'INSERT INTO ops_limits(key,bucket,count) VALUES(?,?,1) ON CONFLICT(key,bucket) DO UPDATE SET count=count+1 RETURNING count',key,bucket);
 return Number(row?.count)<=max;
}
const ipKey=async(env,req)=>mac(env.OTP_HMAC_SECRET,'ip:'+String(req.headers.get('CF-Connecting-IP')||'unknown'));
const emailHash=(env,email)=>mac(env.OTP_HMAC_SECRET,'email:'+email);
const ORDER_EMAIL_SQL="lower(trim(json_extract(details,'$.contact.buyerEmail')))";
async function hasOrders(env,email){return !!await first(env,"SELECT 1 AS found FROM ops_confirmed_orders WHERE "+ORDER_EMAIL_SQL+"=? AND status<>'cod_cancelled' LIMIT 1",email)}
async function readBody(req){
 if(!req.headers.get('Content-Type')?.startsWith('application/json'))fail(415,'JSON required.');
 const raw=await req.text();if(raw.length>4096)fail(413,'Request too large.');
 let b;try{b=JSON.parse(raw)}catch{fail(400,'Invalid request.')}
 if(!b||typeof b!=='object'||Array.isArray(b))fail(400,'Invalid request.');return b;
}
const b64u=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const b64=bytes=>b64u(bytes).replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-b64u(bytes).length%4)%4);
function mime(to,content,id){
 if(!emailKey(to)||/[\r\n]/.test(to)||!/^[-a-zA-Z0-9_.:]{3,120}$/.test(id))throw Error('Invalid email envelope');
 const boundary='wtg_'+rnd(12), encoded=s=>'=?UTF-8?B?'+b64(enc.encode(s))+'?=';
 const chunk=s=>b64(enc.encode(s)).match(/.{1,76}/g)?.join('\r\n')||'';
 return ['From: What To Gift <'+SENDER+'>','To: '+to,'Reply-To: '+SENDER,'Subject: '+encoded(content.subject),'Message-ID: <'+id+'@shopwhattogift.in>','MIME-Version: 1.0','Content-Type: multipart/alternative; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',chunk(content.textBody),'--'+boundary,'Content-Type: text/html; charset=UTF-8','Content-Transfer-Encoding: base64','',chunk(content.html),'--'+boundary+'--',''].join('\r\n');
}
let gmailToken=null,gmailExpiry=0,shipToken=null,shipExpiry=0;
async function accessToken(env,force=false){
 if(!force&&gmailToken&&gmailExpiry>now()+60000)return gmailToken;
 const r=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env.GMAIL_CLIENT_ID,client_secret:env.GMAIL_CLIENT_SECRET,refresh_token:env.GMAIL_REFRESH_TOKEN,grant_type:'refresh_token'}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Object.assign(Error('Gmail authorization failed'),{retryable:true});
 const d=await r.json();if(!d.access_token)throw Error('Gmail authorization response invalid');
 gmailToken=d.access_token;gmailExpiry=now()+Math.min(Number(d.expires_in)||3600,3600)*1000;return gmailToken;
}
export async function sendGmail(env,to,content,id){
 if(!emailConfigured(env))throw Object.assign(Error('Email sending disabled'),{retryable:true});
 const raw=b64u(enc.encode(mime(to,content,id)));
 let token;
 try{token=await accessToken(env)}catch{throw Object.assign(Error('Gmail authorization unavailable'),{retryable:true})}
 for(let i=0;i<2;i++){
  let r;try{r=await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({raw}),signal:AbortSignal.timeout(10000)})}catch{throw Object.assign(Error('Send result uncertain; inspect Sent before retrying'),{uncertain:true})}
  if(r.status===401&&i===0){try{token=await accessToken(env,true)}catch{throw Object.assign(Error('Gmail authorization unavailable'),{retryable:true})}continue}
  if(r.status===429||r.status===403)throw Object.assign(Error('Gmail quota or permission unavailable'),{retryable:true});
  if(!r.ok)throw Object.assign(Error('Send result requires operator review'),{uncertain:true});
  let d;try{d=await r.json()}catch{throw Object.assign(Error('Gmail acknowledgement uncertain'),{uncertain:true})}
  if(!d.id)throw Object.assign(Error('Gmail acknowledgement missing'),{uncertain:true});return String(d.id);
 }
 throw Object.assign(Error('Gmail authorization unavailable'),{retryable:true});
}
async function requestOtp(env,req,b,ctx){
 if(!authConfigured(env))fail(503,'Sign-in is temporarily unavailable. Please use order support.');
 const email=emailKey(b.email);if(!email)fail(400,'Enter a valid checkout email.');
 const ip=await ipKey(env,req),eh=await emailHash(env,email);
 if(!await limit(env,'otp-email:'+eh,600000,3)||!await limit(env,'otp-ip:'+ip,600000,12)||!await limit(env,'otp-global',86400000,150))fail(429,'Too many requests. Try again later.');
 const id=rnd(16),code=code6(),hash=await mac(env.OTP_HMAC_SECRET,'otp:'+id+':'+eh+':'+code);
 await run(env,'INSERT INTO ops_challenges(id,email_hash,code_hash,expires_at) VALUES(?,?,?,?)',id,eh,hash,now()+600000);
 // Identical response whether or not this email has orders; send only to an existing checkout email.
 ctx.waitUntil((async()=>{try{if(await hasOrders(env,email))await sendGmail(env,email,otpContent(code),'otp-'+id)}catch{console.warn('OTP delivery failed; user may request a fresh code.')}})());
 return {ok:true,challengeId:id,message:'If this email is associated with an order, a code will arrive shortly.'};
}
async function verifyOtp(env,req,b){
 if(!authConfigured(env))fail(503,'Sign-in temporarily unavailable.');
 const email=emailKey(b.email);if(!email||!validRef(b.challengeId)||typeof b.code!=='string'||!/^\d{6}$/.test(b.code))fail(400,'Enter the email and six-digit code.');
 const ip=await ipKey(env,req),eh=await emailHash(env,email);
 if(!await limit(env,'otp-verify-ip:'+ip,600000,30)||!await limit(env,'otp-verify-email:'+eh,600000,12))fail(429,'Too many attempts. Try again later.');
 const row=await first(env,'UPDATE ops_challenges SET attempts=attempts+1 WHERE id=? AND email_hash=? AND expires_at>? AND consumed=0 AND attempts<5 RETURNING code_hash',b.challengeId,eh,now());
 const supplied=await mac(env.OTP_HMAC_SECRET,'otp:'+b.challengeId+':'+eh+':'+b.code);
 if(!row||!await constantEqual(supplied,row.code_hash)||!await hasOrders(env,email))fail(401,'Invalid or expired code. Request a new one.');
 const claimed=await run(env,'UPDATE ops_challenges SET consumed=1 WHERE id=? AND consumed=0 AND expires_at>?',b.challengeId,now());
 if(claimed.meta?.changes!==1)fail(401,'Code already used. Request a new one.');
 const token=rnd(32),tokenHash=await sha(token),expiresAt=now()+3600000;
 await run(env,'INSERT INTO ops_sessions(token_hash,email,expires_at) VALUES(?,?,?)',tokenHash,email,expiresAt);
 return {ok:true,token,expiresAt};
}
async function session(env,req){
 const token=(req.headers.get('Authorization')||'').match(/^Bearer ([a-f0-9]{64})$/)?.[1];
 if(!token||!authConfigured(env))fail(401,'Sign in to view your orders.');
 const hash=await sha(token),row=await first(env,'SELECT email FROM ops_sessions WHERE token_hash=? AND expires_at>?',hash,now());
 if(!row)fail(401,'Your session has expired. Please sign in again.');return {email:row.email,hash};
}
async function history(env,req,b){
 const s=await session(env,req),offset=Number.isSafeInteger(b.offset)&&b.offset>=0&&b.offset<=10000?b.offset:0;
 const results=await query(env,"SELECT * FROM ops_confirmed_orders WHERE "+ORDER_EMAIL_SQL+"=? ORDER BY confirmed_at DESC,reference LIMIT 51 OFFSET ?",s.email,offset);
 const orders=[];
 const refs=results.slice(0,50).map(r=>r.reference);
 const meta=refs.length?await query(env,'SELECT * FROM ops_delivery WHERE reference IN ('+refs.map(()=>'?').join(',')+')',...refs):[];
 const by=new Map(meta.map(m=>[m.reference,m]));
 for(const row of results.slice(0,50)){const o=orderFromRow(row);if(o)orders.push(publicOrder(o,by.get(o.reference)))}
 return {orders,nextOffset:results.length>50?offset+50:null};
}
async function handle(env,req,ctx){
 const path=new URL(req.url).pathname;
 if(!env.DB||!siteOrigin(env))return json(env,req,{error:'Service not configured.'},503);
 if(req.headers.get('Origin')!==siteOrigin(env))return json(env,req,{error:'Origin not allowed.'},403);
 if(req.method==='OPTIONS')return json(env,req,null,204);
 if(req.method!=='POST')return json(env,req,{error:'Method not allowed.'},405);
 try{
  const b=await readBody(req);
  if(path==='/account/request-code')return json(env,req,await requestOtp(env,req,b,ctx));
  if(path==='/account/verify-code')return json(env,req,await verifyOtp(env,req,b));
  if(path==='/account/orders')return json(env,req,await history(env,req,b));
  if(path==='/account/logout'){const s=await session(env,req);await run(env,'DELETE FROM ops_sessions WHERE token_hash=?',s.hash);return json(env,req,{ok:true})}
  return json(env,req,{error:'Not found.'},404);
 }catch(e){return json(env,req,{error:e.status?e.message:'Service temporarily unavailable.'},e.status||503)}
}
export async function sheetPost(env,action,data){
 if(!sheetConfigured(env))throw Error('Sheet bridge disabled');
 const payload=JSON.stringify({ops:action,...data}),timestamp=String(now()),signature=await mac(env.OPS_SHEET_SECRET,timestamp+'\n'+payload);
 const r=await fetch(env.OPS_SHEET_URL,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({timestamp,payload,signature}),redirect:'follow',signal:AbortSignal.timeout(20000)});
 if(!r.ok)throw Error('Sheet bridge unavailable');
 const d=await r.json();if(d.ok!==true)throw Error('Sheet bridge rejected');return d;
}
async function shipLogin(env,force=false){
 if(!force&&shipToken&&shipExpiry>now()+60000)return shipToken;
 const r=await fetch('https://apiv2.shiprocket.in/v1/external/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:env.SHIPROCKET_API_EMAIL,password:env.SHIPROCKET_API_PASSWORD}),signal:AbortSignal.timeout(8000)});
 if(!r.ok)throw Error('Shiprocket API authorization failed');
 const d=await r.json();if(!d.token)throw Error('Shiprocket authorization invalid');
 shipToken=d.token;shipExpiry=now()+3600000;return shipToken;
}
async function trackOrder(env,reference){
 if(!shipConfigured(env)||!validRef(reference))return null;
 const u=new URL('https://apiv2.shiprocket.in/v1/external/courier/track'); // actual channel-order tracking route below
 // Official GET /courier/track?order_id=... (channel order ID).
 u.searchParams.set('order_id',reference);u.searchParams.set('channel_id',env.SHIPROCKET_CHANNEL_ID);
 let token=await shipLogin(env);
 for(let i=0;i<2;i++){
  const r=await fetch(u,{headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)});
  if(r.status===401&&i===0){token=await shipLogin(env,true);continue}
  if(!r.ok)return null;
  const d=await r.json();return parseTracking(d);
 }
 return null;
}
function sheetRow(o){return {reference:o.reference,paidAt:o.paidAt,createdAt:o.confirmedAt,method:o.method,status:o.payment,paymentId:o.paymentId,amount:o.amount,shipping:o.shipping,discount:o.discount,items:o.items.map(({id,quantity})=>({id,quantity})),contact:o.contact}}
export async function syncOrders(env){
 // One authenticated batch of up to 100; existing single-order receiver remains compatible.
 const rows=await query(env,`SELECT o.* FROM ops_confirmed_orders o LEFT JOIN ops_sheet_receipts s ON o.reference=s.reference
 WHERE s.reference IS NULL OR s.payment_status<>o.status ORDER BY o.confirmed_at LIMIT 100`);
 const orders=rows.map(orderFromRow).filter(Boolean);
 // Persist queue and meta whether sheets is down or up. Existing live checkout still does immediate single-row sync.
 if(orders.length){
  const refs=JSON.stringify(orders.map(o=>o.reference));
  const cutoff=Date.parse(env.OPS_EMAIL_START_AT||'');
  const cutoffIso=Number.isFinite(cutoff)?new Date(cutoff).toISOString():null;
  await env.DB.batch([
   db(env,"INSERT OR IGNORE INTO ops_delivery(reference,stage,updated_at) SELECT reference,'confirmed',? FROM ops_confirmed_orders WHERE reference IN (SELECT value FROM json_each(?))",iso(),refs),
   db(env,"INSERT OR IGNORE INTO ops_email(event_id,reference,event_kind,state,created_at) SELECT reference||':confirmed',reference,'confirmed',CASE WHEN ? IS NOT NULL AND confirmed_at>=? AND status<>'cod_cancelled' THEN 'pending' ELSE 'suppressed' END,? FROM ops_confirmed_orders WHERE reference IN (SELECT value FROM json_each(?))",cutoffIso,cutoffIso,iso(),refs)
  ]);
 }

 if(!orders.length||!sheetConfigured(env))return {queued:orders.length,synced:0};
 let reply;try{reply=await sheetPost(env,'orders',{orders:orders.map(sheetRow)})}catch{console.warn('Order batch pending sheet receipt.');return {queued:orders.length,synced:0}}
 const accepted=new Set(Array.isArray(reply.accepted)?reply.accepted:[]);
 const marked=orders.filter(o=>accepted.has(o.reference));
 if(marked.length)await run(env,"INSERT INTO ops_sheet_receipts(reference,synced_at,payment_status) SELECT reference,?,status FROM ops_confirmed_orders WHERE reference IN (SELECT value FROM json_each(?)) ON CONFLICT(reference) DO UPDATE SET synced_at=excluded.synced_at,payment_status=excluded.payment_status",iso(),JSON.stringify(marked.map(o=>o.reference)));

 return {queued:orders.length,synced:marked.length};
}
async function updateDelivery(env,reference,candidate,shipments){
 const old=await first(env,'SELECT * FROM ops_delivery WHERE reference=?',reference);if(!old)return;
 const stage=nextStage(old.stage,candidate),t=iso();
 let encoded=old.shipments;
 if(Array.isArray(shipments)&&shipments.length)encoded=JSON.stringify(shipments);
 if(stage===old.stage&&encoded===old.shipments)return;
 const eventChanged=stage!==old.stage&&stage!=='confirmed';
 const stampCols={packing:'packed_at',dispatched:'dispatched_at',out_for_delivery:'out_for_delivery_at',delivered:'delivered_at'};
 const col=stampCols[stage];
 const q='UPDATE ops_delivery SET stage=?,shipments=?,updated_at=?,sheet_dirty=1'+(col?', '+col+'=COALESCE('+col+',?)':'')+' WHERE reference=? AND updated_at=?';
 const args=[stage,encoded,t,...(col?[t]:[]),reference,old.updated_at];
 const stmts=[db(env,q,...args)];
 if(eventChanged)stmts.push(db(env,"INSERT OR IGNORE INTO ops_email(event_id,reference,event_kind,state,created_at) SELECT ?,?,?,'pending',? WHERE EXISTS(SELECT 1 FROM ops_delivery WHERE reference=? AND updated_at=? AND stage=?)",reference+':'+stage,reference,stage,t,reference,t,stage));
 await env.DB.batch(stmts);
}
async function packingAndTracking(env){
 const candidates=await query(env,`SELECT o.reference,d.stage,d.last_checked_at FROM ops_confirmed_orders o JOIN ops_delivery d ON o.reference=d.reference
 WHERE o.status<>'cod_cancelled' AND d.stage<>'delivered' AND EXISTS(SELECT 1 FROM json_each(json_extract(o.details,'$.items')) WHERE json_extract(value,'$.id')<>'little-reset')
 ORDER BY COALESCE(d.last_checked_at,''),o.confirmed_at LIMIT 8`);
 if(!candidates.length)return;
 if(sheetConfigured(env)){
  try{const reply=await sheetPost(env,'packing',{references:candidates.map(x=>x.reference)});const requested=new Set(candidates.map(x=>x.reference));for(const r of reply.packing||[])if(requested.has(r))await updateDelivery(env,r,'packing',null)}catch{console.warn('Packing import pending.')}
 }
 const started=now();
 // Read-only Shiprocket lookup. A checkout reference MUST be the merchant channel order ID.
 // No calls create shipments, assign AWBs, request pickup, or charge the account.
 for(const c of candidates){
  if(now()-started>25000)break;
  try{if(shipConfigured(env)){const t=await trackOrder(env,c.reference);if(t)await updateDelivery(env,c.reference,t.stage,t.shipments)}}catch{console.warn('Shiprocket tracking temporarily unavailable.')}
  await run(env,'UPDATE ops_delivery SET last_checked_at=? WHERE reference=?',iso(),c.reference);
 }
}
async function syncStatuses(env){
 if(!sheetConfigured(env))return;
 const rows=await query(env,`SELECT d.*,o.details,o.amount,o.shipping,o.method,o.status,o.payment_id,o.created_at,o.paid_at,o.confirmed_at,
 (SELECT sent_at FROM ops_email e WHERE e.reference=d.reference AND e.event_kind='confirmed') AS confirmation_sent,
 (SELECT json_object('event_kind',event_kind,'state',state,'sent_at',sent_at,'error',error) FROM ops_email e WHERE e.reference=d.reference AND e.state IN('sent','review','pending') ORDER BY CASE e.state WHEN 'review' THEN 0 WHEN 'sent' THEN 1 ELSE 2 END, COALESCE(e.sent_at,e.created_at) DESC LIMIT 1) AS latest_email
 FROM ops_delivery d JOIN ops_confirmed_orders o ON o.reference=d.reference
 JOIN ops_sheet_receipts s ON s.reference=d.reference WHERE d.sheet_dirty=1 ORDER BY d.updated_at LIMIT 60`);
 const changes=[];
 for(const r of rows){const o=orderFromRow(r);if(!o)continue;const p=publicOrder(o,r);let latest=null;try{latest=JSON.parse(r.latest_email)}catch{};const audit={confirmationSent:r.confirmation_sent||'',latest:latest?STAGES[latest.event_kind]+' · '+latest.state+(latest.sent_at?' · '+latest.sent_at:'')+(latest.error?' · '+latest.error:''):''};changes.push({reference:r.reference,updatedAt:r.updated_at,stage:p.stage,shipments:p.shipments,createdAt:o.confirmedAt,packedAt:r.packed_at||'',dispatchedAt:r.dispatched_at||'',outForDeliveryAt:r.out_for_delivery_at||'',deliveredAt:r.delivered_at||'',...audit})}
 if(!changes.length)return;
 try{
  const reply=await sheetPost(env,'status',{changes}),accepted=new Set(reply.accepted||[]);
  const ack=changes.filter(c=>accepted.has(c.reference)).map(c=>({reference:c.reference,updatedAt:c.updatedAt}));
  if(ack.length)await run(env,"UPDATE ops_delivery SET sheet_dirty=0 WHERE EXISTS(SELECT 1 FROM json_each(?) j WHERE json_extract(j.value,'$.reference')=ops_delivery.reference AND json_extract(j.value,'$.updatedAt')=ops_delivery.updated_at)",JSON.stringify(ack));
 }catch{console.warn('Shipment/email audit sync pending.')}
}
async function processEmails(env){
 if(!emailConfigured(env))return;
 // A crash after Gmail accepted a message is ambiguous: never blindly resend a leased message.
 await env.DB.batch([db(env,"UPDATE ops_delivery SET sheet_dirty=1,updated_at=? WHERE reference IN (SELECT reference FROM ops_email WHERE state='sending' AND lease_until<?)",iso(),now()),db(env,"UPDATE ops_email SET state='review',error='Interrupted send; inspect brand Sent folder before retry' WHERE state='sending' AND lease_until<?",now())]);
 const rows=await query(env,`SELECT e.*,o.details,o.amount,o.shipping,o.method,o.status,o.payment_id,o.created_at AS order_created_at,o.paid_at,o.confirmed_at,d.stage AS delivery_stage,d.shipments

 FROM ops_email e JOIN ops_confirmed_orders o ON o.reference=e.reference LEFT JOIN ops_delivery d ON d.reference=e.reference
 WHERE e.state='pending' AND e.next_attempt<=? ORDER BY CASE e.event_kind WHEN 'confirmed' THEN 0 ELSE 1 END,e.created_at LIMIT 10`,now());
 const started=now();
 for(const r of rows){
  if(now()-started>25000)break;
  const o=orderFromRow({...r,created_at:r.order_created_at});
  if(!o||o.canceled){await run(env,"UPDATE ops_email SET state='suppressed',error='Order unavailable or cancelled' WHERE event_id=?",r.event_id);continue}
  const d={stage:r.delivery_stage,shipments:r.shipments};
  // Skip obsolete shipment milestones if several scans arrive before a message is sent.
  if(r.event_kind!=='confirmed'&&d?.stage!==r.event_kind){await run(env,"UPDATE ops_email SET state='suppressed',error='Superseded by newer courier update' WHERE event_id=?",r.event_id);continue}
  const lease=await run(env,"UPDATE ops_email SET state='sending',attempts=attempts+1,lease_until=? WHERE event_id=? AND state='pending'",now()+120000,r.event_id);
  if(lease.meta?.changes!==1)continue;
  try{
   const id=await sendGmail(env,o.contact.buyerEmail,emailContent(o,r.event_kind,d),r.event_id.replace(':','-'));
   await run(env,"UPDATE ops_email SET state='sent',sent_at=?,provider_id=?,error=NULL,lease_until=NULL WHERE event_id=?",iso(),id,r.event_id);
  }catch(e){
   const retry=e.retryable&&!e.uncertain&&r.attempts<5;
   await run(env,"UPDATE ops_email SET state=?,error=?,next_attempt=?,lease_until=NULL WHERE event_id=?",retry?'pending':'review',String(e.message).slice(0,150),now()+Math.min(3600000,60000*2**r.attempts),r.event_id);
  }
  await run(env,'UPDATE ops_delivery SET sheet_dirty=1,updated_at=? WHERE reference=?',iso(),r.reference);
 }
}
async function cleanup(env){
 const t=now();await env.DB.batch([db(env,'DELETE FROM ops_challenges WHERE expires_at<?',t),db(env,'DELETE FROM ops_sessions WHERE expires_at<?',t),db(env,'DELETE FROM ops_limits WHERE (key LIKE ? AND bucket<?) OR (key NOT LIKE ? AND bucket<?)','otp-global',Math.floor(t/86400000)-2,'otp-global',Math.floor(t/600000)-144)]);
}
export async function runScheduled(env,options={}){
 if(!env.DB||env.OPS_SCHEDULE_ENABLED!=='true')return;
 const name=options.trackingOnly?'tracking':'orders';
 const lease=await first(env,"INSERT INTO ops_lease(name,until_ms) VALUES(?,?) ON CONFLICT(name) DO UPDATE SET until_ms=excluded.until_ms WHERE ops_lease.until_ms<? RETURNING until_ms",name,now()+120000,now());
 if(!lease)return;
 try{
  // Sheet batch is first; email and courier errors never roll back a confirmed payment.
  if(options.trackingOnly){await packingAndTracking(env);await syncStatuses(env);return}
  await syncOrders(env);
  if(!options.syncOnly){await processEmails(env);await cleanup(env)}
 }finally{await run(env,"DELETE FROM ops_lease WHERE name=? AND until_ms=?",name,lease.until_ms)}
}
export default {fetch(request,env,ctx){return handle(env,request,ctx)},async scheduled(_event,env,ctx){ctx.waitUntil(runScheduled(env,{trackingOnly:_event.cron==='*/2 * * * *'}).catch(()=>console.warn('Customer operations run failed; existing orders remain in D1.')))}};
// Cloudflare calls fetch(request, env, ctx), not (env, request, ctx).
export const __test={handle,requestOtp,verifyOtp,history,processEmails,updateDelivery,trackOrder,syncStatuses};
