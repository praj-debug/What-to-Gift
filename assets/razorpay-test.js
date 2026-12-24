/* WTG test checkout — no live payments, no shipping/fulfilment. */
(() => {
  const isTest = new URLSearchParams(location.search).get('razorpay-test') === '1';
  const button = document.getElementById('paymentButton');
  const status = document.getElementById('paymentStatus');
  const retry = document.getElementById('paymentRetry');
  const deliveryPanel = document.getElementById('deliveryDetails');
  const deliveryForm = document.getElementById('deliveryForm');
  const demo = {buyerName:'Test Buyer',buyerEmail:'test@example.com',buyerPhone:'9999999999',recipientName:'Test Recipient',addressLine1:'Test Flat, Sample Building',addressLine2:'Sample locality',deliveryCity:'Mumbai',deliveryState:'Maharashtra',deliveryPin:'400001',deliveryNote:'Test delivery only',updatePreference:'both'};
  document.getElementById('fillDemoDelivery').addEventListener('click',()=>{
    for (const [id,value] of Object.entries(demo)) document.getElementById(id).value=value;
  });
  deliveryForm.addEventListener('submit',e=>e.preventDefault());
  function validateDelivery(){
    if (!isTest) return true;
    return deliveryForm.reportValidity();
  }
  document.getElementById('codPreviewButton').addEventListener('click',e=>{
    if (isTest && document.getElementById('codReceipt').hidden && !validateDelivery()) {e.stopImmediatePropagation();e.preventDefault();}
  },true);
  const config = window.WTG_TEST_PAYMENT_API || '';
  let api = '';
  try { const url = new URL(config); if (url.protocol === 'https:' && url.hostname.endsWith('.workers.dev') && url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password) api = url.origin; } catch {}
  const keyId = 'rzp_test_UFo8sgjJ4JtNOZ';
  let busy = false, pending = null, sdkPromise;
  function message(text) { status.textContent = text; status.hidden = !isTest || reviewMode === 'shortlist' || !text; }
  function items() { return gifts.filter(g => basketQty(g.id)).map(g => ({id:g.id, quantity:basketQty(g.id), price:g.price, actual:g.actual,digital:!!g.digital})); }
  function update() {
    const basket = items(), subtotal = basket.reduce((s,i)=>s+i.price*i.quantity,0);
    const visible = isTest && reviewMode === 'cart';
    deliveryPanel.hidden = !visible || !basket.length;
    const digitalOnly=basket.length>0&&basket.every(i=>i.digital);
    const shipping=document.getElementById('shippingFields');shipping.hidden=digitalOnly;shipping.disabled=digitalOnly;
    document.getElementById('deliveryHeading').textContent=digitalOnly?'Contact details (digital product)':'Contact & delivery details';
    if (!isTest) { button.hidden = reviewMode === 'shortlist'; button.disabled = true; button.textContent = 'Online payment — coming soon'; button.title = 'Razorpay is not configured yet'; button.style.opacity='.55'; button.style.cursor='not-allowed'; retry.hidden=true; status.hidden=true; return; }
    button.hidden = !visible;
    retry.hidden = !visible || !pending || busy;
    status.hidden = !visible || !status.textContent;
    button.disabled = !api || busy || !!pending || !basket.length || basket.some(i => !i.actual);
    button.textContent = 'Pay '+money(subtotal)+' — Razorpay TEST';
    if (!visible || busy || pending) return;
    if (!api) message('Test checkout backend not connected. COD preview is unchanged.');
    else if (basket.some(i=>!i.actual)) message('Remove concept gifts to run a test payment; their prices are estimated.');
    else if (!basket.length) message('Add an available gift to test payment.');
    else if (!status.dataset.result) message(digitalOnly?'Simulated digital payment only. No shipping, live charge or file delivery.':'Simulated payment only. Item subtotal; shipping excluded. Nothing will be dispatched.');
  }
  window.updateTestCheckout = update;
  async function post(path, body) {
    const response = await fetch(api+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),cache:'no-store'});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Test checkout unavailable.');
    return data;
  }
  function loadSdk() {
    if (window.Razorpay) return Promise.resolve();
    if (!sdkPromise) sdkPromise = new Promise((resolve,reject) => {
      const script = document.createElement('script');
      script.src='https://checkout.razorpay.com/v1/checkout.js';
      script.onload=()=>window.Razorpay ? resolve() : reject(new Error('Checkout could not load.'));
      script.onerror=()=>{script.remove();reject(new Error('Checkout could not load.'));};
      document.head.append(script);
    }).catch(e=>{sdkPromise=null;throw e;});
    return sdkPromise;
  }
  async function check() {
    if (!pending) return;
    busy=true; update(); message('Verifying test payment on the server…');
    try {
      const result = await post('/verify',pending);
      if (result.verified === true && result.testMode === true && result.orderId === pending.orderId &&
          result.paymentId === pending.razorpay_payment_id && result.amount === pending.amount && result.currency === 'INR') {
        const id=result.paymentId; pending=null; status.dataset.result='success';
        message('Test payment verified: '+id+'. Contact and delivery details were previewed only. No actual order, shipment or tracking notification. Cart preserved.');
      } else { message('Payment not yet captured or verified. Check Razorpay Test Mode, then retry verification; do not pay again.'); }
    } catch(e) { message('Verification unavailable: '+e.message+' Retry verification; do not pay again.'); }
    finally {busy=false;update();}
  }
  retry.addEventListener('click',check);
  button.addEventListener('click',async () => {
    if (button.disabled || !isTest || !validateDelivery()) return;
    const basket=items(), subtotal=basket.reduce((s,i)=>s+i.price*i.quantity,0)*100;
    busy=true; delete status.dataset.result; update(); message('Creating a test payment order…');
    try {
      await loadSdk();
      const order=await post('/orders',{items:basket.map(({id,quantity})=>({id,quantity}))});
      if (order.testMode!==true || order.keyId!==keyId || order.amount!==subtotal || order.currency!=='INR' || !order.orderId || !order.token) throw new Error('Server quote differs from the cart. No payment started.');
      let handled=false;
      const checkout = new window.Razorpay({
        key:keyId, amount: order.amount, currency:'INR', order_id:order.orderId,
        name:'What to Gift | The Gifting Store', description:'TEST payment — no dispatch',
        theme:{color:'#76293e'},
        handler: (result) => {
          handled=true;
          pending={orderId:order.orderId,amount:order.amount,receipt:order.receipt,token:order.token,
            razorpay_order_id:result.razorpay_order_id,razorpay_payment_id:result.razorpay_payment_id,razorpay_signature:result.razorpay_signature};
          void check();
        },
        modal:{ondismiss:()=>{if(!handled){busy=false;status.dataset.result='cancelled';message('Test checkout closed. Cart unchanged.');update();}}}
      });
      checkout.on('payment.failed',()=>{message('Test payment failed. Retry inside Razorpay or close checkout.');});
      checkout.open();
    } catch(e) {busy=false;status.dataset.result='error';message(e.message+' Cart unchanged.');update();}
  });
  update();
})();
