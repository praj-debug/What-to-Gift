// What to Gift — Razorpay TEST MODE ONLY. No dispatch or real order fulfilment.
const KEY_ID = 'rzp_test_UFo8sgjJ4JtNOZ';
const ORIGIN = 'https://praj-debug.github.io';
const CATALOG = Object.freeze({calendar: 14900, futures: 29900, 'little-reset': 4900});
const encoder = new TextEncoder();
const idPattern = /^(order|pay)_[A-Za-z0-9]{1,64}$/;
function fail(message, status = 400) { throw Object.assign(new Error(message), {status}); }
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {status, headers: {
    'Content-Type': 'application/json', 'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': ORIGIN, 'Vary': 'Origin',
    'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type'
  }});
}
function quote(items) {
  if (!Array.isArray(items) || !items.length || items.length > Object.keys(CATALOG).length) fail('Select available products only.');
  const seen = new Set();
  let amount = 0;
  for (const item of items) {
    if (!item || !Object.hasOwn(CATALOG, item.id) || seen.has(item.id) ||
        !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 999) fail('Invalid product or quantity.');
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
    if (origin !== ORIGIN) return json({error:'Origin not allowed.'},403);
    const path = new URL(request.url).pathname;
    if (!['/orders','/verify'].includes(path)) return json({error:'Not found.'},404);
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers:json({}).headers});
    if (request.method !== 'POST') return json({error:'Method not allowed.'},405);
    if (!KEY_ID.startsWith('rzp_test_') || !env.RAZORPAY_KEY_SECRET) return json({error:'Test backend is not configured.'},503);
    try {
      if (!request.headers.get('Content-Type')?.startsWith('application/json')) fail('JSON required.',415);
      const raw = await request.text();
      if (raw.length > 8192) fail('Request too large.',413);
      let body; try { body = JSON.parse(raw); } catch { fail('Invalid JSON.'); }
      if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Invalid request.');
      return json(path === '/orders' ? await createOrder(env,body) : await verifyOrder(env,body));
    } catch (error) {
      return json({error:error.status ? error.message : 'Test checkout unavailable. Please retry.'},error.status || 500);
    }
  }
};
