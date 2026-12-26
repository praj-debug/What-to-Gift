// What to Gift — Razorpay TEST MODE ONLY. No dispatch or real order fulfilment.
const KEY_ID = 'rzp_test_UFo8sgjJ4JtNOZ';
const ORIGIN = 'https://praj-debug.github.io';
const SANDBOX_ORIGIN = 'https://what-to-gift-payments-testcopy.prajumane114.workers.dev';
const SANDBOX_HTML = "<!doctype html><html lang=\"en\"><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"><meta name=\"robots\" content=\"noindex,nofollow\"><title>What to Gift? | Payment sandbox</title><style>body{margin:0;background:#fdf5e5;color:#382323;font:16px/1.55 system-ui,sans-serif}main{max-width:560px;margin:40px auto;padding:24px}h1{color:#910b16;margin:0;font-size:30px}h2{font-size:18px}section{background:#fffaf3;border:1px solid #e7d4c4;border-radius:12px;padding:20px;margin:16px 0}label{display:flex;justify-content:space-between;align-items:center;gap:16px;padding:12px 0;border-bottom:1px solid #e7d4c4}input{width:60px;font:inherit;padding:6px}button{font:600 15px system-ui;border:0;border-radius:6px;padding:13px 18px;background:#910b16;color:white;cursor:pointer}button:disabled{opacity:.5;cursor:not-allowed}#retry{background:#715954;margin-top:8px}#status{white-space:pre-wrap;overflow-wrap:anywhere}small{color:#715954}.test{color:#910b16;font-weight:700;font-size:13px;letter-spacing:.08em}strong{font-size:20px}</style><main><div class=\"test\">TEST MODE — NO REAL MONEY</div><h1>What to Gift?</h1><p>Payment integration sandbox. No customer order, shipping, inventory deduction or digital delivery.</p><section><h2>Test basket</h2><label>2027 — The Year I Become Her · ₹149<input type=\"number\" min=\"0\" max=\"20\" step=\"1\" id=\"calendar\" value=\"1\"></label><label>Twelve Little Futures · ₹299<input type=\"number\" min=\"0\" max=\"20\" step=\"1\" id=\"futures\" value=\"0\"></label><label>The Little Reset · ₹49<input type=\"number\" min=\"0\" max=\"1\" step=\"1\" id=\"little-reset\" value=\"0\"></label><p>Test total: <strong id=\"total\">₹149</strong></p><button id=\"pay\" type=\"button\" disabled>Open Razorpay test checkout</button><br><button id=\"retry\" type=\"button\" hidden>Retry verification</button><p id=\"status\" role=\"status\" aria-live=\"polite\">Checking sandbox configuration…</p></section><small>Use only <a href=\"https://razorpay.com/docs/payments/payments/test-card-details/\" target=\"_blank\" rel=\"noopener noreferrer\">official Razorpay test card or UPI details</a>. Do not enter real card or customer information.</small></main><script>\n(()=>{const prices={calendar:14900,futures:29900,'little-reset':4900},get=id=>document.getElementById(id),pay=get('pay'),retry=get('retry'),status=get('status');let ready=false,busy=false,pending=null,sdk;\nconst message=s=>status.textContent=s;\nconst items=()=>Object.keys(prices).map(id=>({id,quantity:Number(get(id).value)})).filter(i=>i.quantity!==0);\nfunction amount(){return items().reduce((s,i)=>s+prices[i.id]*i.quantity,0)}\nfunction valid(){return Object.keys(prices).every(id=>{let q=Number(get(id).value);return Number.isInteger(q)&&q>=0&&q<=(id==='little-reset'?1:20)})&&items().length>0}\nfunction update(){get('total').textContent=valid()?'₹'+(amount()/100).toFixed(2):'—';pay.disabled=!ready||busy||!!pending||!valid();retry.hidden=!pending;retry.disabled=busy;for(const id of Object.keys(prices))get(id).disabled=busy||!!pending}\nfor(const id of Object.keys(prices))get(id).addEventListener('input',update);\nasync function post(path,data){const r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),cache:'no-store'});const body=await r.json();if(!r.ok)throw Error(body.error||'Sandbox unavailable');return body}\nfunction loadSdk(){if(window.Razorpay)return Promise.resolve();if(!sdk)sdk=new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='https://checkout.razorpay.com/v1/checkout.js';s.onload=()=>window.Razorpay?resolve():reject(Error('Checkout unavailable'));s.onerror=()=>{s.remove();reject(Error('Checkout unavailable'))};document.head.append(s)}).catch(e=>{sdk=null;throw e});return sdk}\nasync function verify(){if(!pending)return;busy=true;update();message('Verifying test capture on server…');try{const r=await post('/verify',pending);if(r.verified===true&&r.testMode===true&&r.orderId===pending.orderId&&r.paymentId===pending.razorpay_payment_id&&r.amount===pending.amount&&r.currency==='INR'){message('TEST PAYMENT VERIFIED — '+r.paymentId+'\\nNo real money charged. Nothing will be dispatched.');try{sessionStorage.removeItem('wtg-sandbox-pending')}catch{}pending=null}else message('Test capture not confirmed. Retry verification; do not pay again.')}catch(e){message(e.message+' Retry verification; do not pay again.')}finally{busy=false;update()}}\nretry.addEventListener('click',verify);\npay.addEventListener('click',async()=>{if(pay.disabled)return;busy=true;update();message('Creating a test order…');try{await loadSdk();const order=await post('/orders',{items:items()});if(order.testMode!==true||!/^rzp_test_[A-Za-z0-9]+$/.test(order.keyId)||order.amount!==amount()||order.currency!=='INR'||!/^order_[A-Za-z0-9]+$/.test(order.orderId)||!order.token)throw Error('Test quote mismatch. No checkout opened.');let handled=false;const rz=new Razorpay({key:order.keyId,amount:order.amount,currency:'INR',order_id:order.orderId,name:'What to Gift? — TEST ONLY',description:'Sandbox; no fulfilment',theme:{color:'#910b16'},handler:r=>{handled=true;pending={orderId:order.orderId,receipt:order.receipt,amount:order.amount,token:order.token,razorpay_order_id:r.razorpay_order_id,razorpay_payment_id:r.razorpay_payment_id,razorpay_signature:r.razorpay_signature};try{sessionStorage.setItem('wtg-sandbox-pending',JSON.stringify(pending))}catch{}void verify()},modal:{ondismiss:()=>{if(!handled){busy=false;message('Test checkout closed. No order fulfilment.');update()}}}});rz.on('payment.failed',()=>message('Test payment failed. Retry within Razorpay or close checkout.'));rz.open()}catch(e){busy=false;message(e.message);update()}});\ntry{const p=JSON.parse(sessionStorage.getItem('wtg-sandbox-pending')||'null');if(p&&/^order_[A-Za-z0-9]+$/.test(p.orderId)&&/^pay_[A-Za-z0-9]+$/.test(p.razorpay_payment_id))pending=p}catch{}\nfetch('/sandbox/config',{cache:'no-store'}).then(r=>r.json()).then(c=>{ready=c.ready===true&&c.testMode===true;if(pending)message('An existing test payment requires verification.');else message(ready?'Test backend configured. Use a simulated payment only.':'Test backend unavailable; check encrypted test credentials.');update()}).catch(()=>{message('Test backend unavailable.');update()});\n})();\n</script></html>";
const CATALOG = Object.freeze({calendar: 14900, futures: 29900, 'little-reset': 4900});
const encoder = new TextEncoder();
const idPattern = /^(order|pay)_[A-Za-z0-9]{1,64}$/;
function fail(message, status = 400) { throw Object.assign(new Error(message), {status}); }
function json(data, status = 200, origin = ORIGIN) {
  return new Response(JSON.stringify(data), {status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': origin, 'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'
  }});
}
function quote(items) {
  if (!Array.isArray(items) || !items.length || items.length > Object.keys(CATALOG).length) fail('Select available products only.');
  const seen = new Set();
  let amount = 0;
  for (const item of items) {
    if (!item || !Object.hasOwn(CATALOG, item.id) || seen.has(item.id) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 20 || (item.id === 'little-reset' && item.quantity !== 1)) fail('Invalid product or quantity.');
    seen.add(item.id);
    amount += CATALOG[item.id] * item.quantity;
  }
  return amount;
}
async function macKey(secret) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), {name:'HMAC', hash:'SHA-256'}, false, ['sign','verify']);
}
async function sign(key, message) {
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(message)));
  return Array.from(bytes, b => b.toString(16).padStart(2,'0')).join('');
}
async function verify(key, message, signature) {
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const bytes = Uint8Array.from(signature.match(/../g), x => parseInt(x,16));
  return crypto.subtle.verify('HMAC', key, bytes, encoder.encode(message));
}
async function razor(env, path, body) {
  const response = await fetch('https://api.razorpay.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {Authorization: 'Basic ' + btoa(KEY_ID + ':' + env.RAZORPAY_KEY_SECRET), 'Content-Type':'application/json'},
    ...(body ? {body: JSON.stringify(body)} : {})
  });
  if (!response.ok) fail('Razorpay test API unavailable. Check credentials and dashboard.', 502);
  return response.json();
}
function contextMessage(id, amount, receipt) { return 'wtg-test-v1|' + id + '|' + amount + '|' + receipt; }
async function createOrder(env, body) {
  const amount = quote(body.items);
  const receipt = 'wtg_test_' + crypto.randomUUID().replaceAll('-','').slice(0,24);
  const order = await razor(env,'orders',{
    amount, currency:'INR', receipt, partial_payment:false,
    notes: {purpose:'WTG_TEST_ONLY_NO_FULFILMENT', items:body.items.map(i=>i.id+':'+i.quantity).join(',')}
  });
  if (!idPattern.test(order.id) || !order.id.startsWith('order_') || order.amount !== amount ||
      order.currency !== 'INR' || order.receipt !== receipt) fail('Unexpected test order response.',502);
  const token = await sign(await macKey(env.RAZORPAY_KEY_SECRET), contextMessage(order.id,amount,receipt));
  return {keyId:KEY_ID, orderId:order.id, amount, currency:'INR', receipt, token, testMode:true};
}
async function verifyOrder(env, body) {
  const {orderId, amount, receipt, token, razorpay_order_id, razorpay_payment_id, razorpay_signature} = body;
  if (typeof orderId !== 'string' || !idPattern.test(orderId) || !orderId.startsWith('order_') ||
      razorpay_order_id !== orderId || typeof razorpay_payment_id !== 'string' ||
      !idPattern.test(razorpay_payment_id) || !razorpay_payment_id.startsWith('pay_') ||
      !Number.isSafeInteger(amount) || amount < 4900 ||
      typeof receipt !== 'string' || !/^wtg_test_[a-f0-9]{24}$/.test(receipt)) fail('Invalid verification request.');
  const key = await macKey(env.RAZORPAY_KEY_SECRET);
  if (!(await verify(key,contextMessage(orderId,amount,receipt),token)) ||
      !(await verify(key,orderId+'|'+razorpay_payment_id,razorpay_signature))) fail('Payment signature verification failed.',403);
  const [order,payment] = await Promise.all([razor(env,'orders/'+orderId),razor(env,'payments/'+razorpay_payment_id)]);
  if (order.id !== orderId || order.receipt !== receipt || order.currency !== 'INR' || order.amount !== amount ||
      order.notes?.purpose !== 'WTG_TEST_ONLY_NO_FULFILMENT' ||
      payment.id !== razorpay_payment_id || payment.order_id !== orderId ||
      payment.amount !== amount || payment.currency !== 'INR') fail('Payment does not match the test order.',409);
  if (payment.status !== 'captured' || order.status !== 'paid' || order.amount_paid !== amount ||
      (payment.amount_refunded || 0) !== 0) return {verified:false,status:'pending_or_not_captured',testMode:true};
  return {verified:true,status:'captured',orderId,paymentId:payment.id,amount,currency:'INR',testMode:true};
}
export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin');
    const url = new URL(request.url), path = url.pathname;
    const sandbox = url.origin === SANDBOX_ORIGIN;
    if (sandbox && request.method === 'GET' && path === '/sandbox') return new Response(SANDBOX_HTML,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow','X-Frame-Options':'DENY'}});
    if (sandbox && request.method === 'GET' && path === '/sandbox/config') return json({testMode:true,ready:KEY_ID.startsWith('rzp_test_')&&!!env.RAZORPAY_KEY_SECRET},200,SANDBOX_ORIGIN);
    if (origin !== ORIGIN && !(sandbox && origin === SANDBOX_ORIGIN)) return json({error:'Origin not allowed.'},403);
    if (!['/orders','/verify'].includes(path)) return json({error:'Not found.'},404);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:json({},200,origin).headers});
    if (request.method !== 'POST') return json({error:'Method not allowed.'},405);
    if (!KEY_ID.startsWith('rzp_test_') || !env.RAZORPAY_KEY_SECRET) return json({error:'Test backend is not configured.'},503);
    try {
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('JSON required.',415);
      const raw = await request.text();
      if (raw.length > 8192) fail('Request too large.',413);
      let body; try { body = JSON.parse(raw); } catch { fail('Invalid JSON.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid request.');
      return json(path === '/orders' ? await createOrder(env,body) : await verifyOrder(env,body),200,origin);
    } catch (error) {
      return json({error:error.status ? error.message : 'Test checkout unavailable. Please retry.'},error.status || 500,origin);
    }
  }
};
