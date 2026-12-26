import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import worker from './worker.mjs';
const secret='mock-secret-not-real';
const env={RAZORPAY_KEY_SECRET:secret}, origin='https://praj-debug.github.io';
let calls=0, order, payment, mockStatus='captured';
globalThis.fetch=async (url,opts)=>{
 calls++;
 assert.equal(opts.headers.Authorization,'Basic '+btoa('rzp_test_UFo8sgjJ4JtNOZ:'+secret));
 if(url.endsWith('/orders')){const body=JSON.parse(opts.body);order={...body,id:'order_ABC123',status:'paid',amount_paid:body.amount};return Response.json(order);}
 if(url.endsWith('/orders/order_ABC123'))return Response.json(order);
 if(url.endsWith('/payments/pay_ABC123'))return Response.json({...payment,status:mockStatus});
 throw Error('Unexpected API URL');
};
async function request(path,body,opts={}){
 return worker.fetch(new Request('https://mock.workers.dev'+path,{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...opts.headers},body:JSON.stringify(body)}),opts.env||env);
}
const start=await request('/orders',{items:[{id:'calendar',quantity:2},{id:'futures',quantity:1}],amount:1});
assert.equal(start.status,200);
const ctx=await start.json();assert.equal(ctx.amount,59700);assert.equal(ctx.testMode,true);
payment={id:'pay_ABC123',order_id:ctx.orderId,amount:ctx.amount,currency:'INR',amount_refunded:0};
const sig=createHmac('sha256',secret).update(ctx.orderId+'|'+payment.id).digest('hex');
const verify={...ctx,razorpay_order_id:ctx.orderId,razorpay_payment_id:payment.id,razorpay_signature:sig};
assert.equal((await (await request('/verify',verify)).json()).verified,true);
mockStatus='authorized'; assert.equal((await (await request('/verify',verify)).json()).verified,false);mockStatus='captured';
payment.amount=1;assert.equal((await request('/verify',verify)).status,409);payment.amount=ctx.amount;
const digital=await request('/orders',{items:[{id:'little-reset',quantity:1}],amount:19900});assert.equal(digital.status,200);const digitalCtx=await digital.json();assert.equal(digitalCtx.amount,4900);payment={id:'pay_ABC123',order_id:digitalCtx.orderId,amount:4900,currency:'INR',amount_refunded:0};const digitalSig=createHmac('sha256',secret).update(digitalCtx.orderId+'|'+payment.id).digest('hex');assert.equal((await(await request('/verify',{...digitalCtx,razorpay_order_id:digitalCtx.orderId,razorpay_payment_id:payment.id,razorpay_signature:digitalSig})).json()).verified,true);
const old=calls;
assert.equal((await request('/verify',{...verify,amount:1})).status,400);
assert.equal((await request('/verify',{...verify,razorpay_signature:'0'.repeat(64)})).status,403);
assert.equal((await request('/verify',{...verify,razorpay_order_id:'order_OTHER'})).status,400);
for (const items of [[{id:'memory',quantity:1}],[{id:'calendar',quantity:0}],[{id:'calendar',quantity:1.5}],[{id:'calendar',quantity:1000}],[{id:'calendar',quantity:1},{id:'calendar',quantity:1}],[]]) assert.equal((await request('/orders',{items})).status,400);
assert.equal((await request('/orders',{items:[]},{headers:{Origin:'https://wrong.example'}})).status,403);
assert.equal((await request('/orders',{items:[]},{env:{}})).status,503);
assert.equal(calls,old);
console.log('PASS: authoritative prices, quantities, concept exclusion, origin, missing secret, signed context, signature, captured vs authorized, payment amount and order mismatch.');

const sandboxOrigin='https://what-to-gift-payments-testcopy.prajumane114.workers.dev';
const page=await worker.fetch(new Request(sandboxOrigin+'/sandbox'),env);assert.equal(page.status,200);assert.match(await page.text(),/TEST MODE — NO REAL MONEY/);assert.equal(page.headers.get('X-Robots-Tag'),'noindex, nofollow');
const settings=await worker.fetch(new Request(sandboxOrigin+'/sandbox/config'),env);assert.deepEqual(await settings.json(),{testMode:true,ready:true});
const missing=await worker.fetch(new Request(sandboxOrigin+'/sandbox/config'),{});assert.equal((await missing.json()).ready,false);
const sameOrigin=await worker.fetch(new Request(sandboxOrigin+'/orders',{method:'POST',headers:{Origin:sandboxOrigin,'Content-Type':'application/json'},body:JSON.stringify({items:[{id:'calendar',quantity:1}]})}),env);assert.equal(sameOrigin.status,200);assert.equal((await sameOrigin.json()).amount,14900);
assert.equal((await request('/orders',{items:[{id:'calendar',quantity:21}]})).status,400);assert.equal((await request('/orders',{items:[{id:'little-reset',quantity:2}]})).status,400);
console.log('PASS: isolated test-only sandbox, configuration gate, same-origin order, cart caps.');
