export const STORE='https://shopwhattogift.in';
export const SENDER='connect.thegiftingstore@gmail.com';
export const NAMES={calendar:'2027 Desk Calendar — The Year I Become Her',futures:'Twelve Little Futures — 2027','little-reset':'The Little Reset — 2027'};
export const STAGES={confirmed:'Order confirmed',packing:'Packing',dispatched:'Dispatched',out_for_delivery:'Out for delivery',delivered:'Delivered',exception:'Delivery needs attention'};
export const RANK={confirmed:0,packing:1,dispatched:2,out_for_delivery:3,delivered:4};
export const validRef=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
export const emailKey=v=>typeof v==='string'&&v.length<=150&&/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(v.trim())?v.trim().toLowerCase():null;
const text=v=>typeof v==='string'?v.trim().slice(0,500):'';
export const dateText=v=>{try{return new Intl.DateTimeFormat('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'}).format(new Date(v))}catch{return ''}};
export const money=p=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(p/100);
export const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function orderFromRow(r){
 if(!r||!validRef(r.reference))return null;
 let d;try{d=JSON.parse(r.details)}catch{return null}
 if(!d||!Array.isArray(d.items)||!d.items.length||d.items.some(i=>!Object.hasOwn(NAMES,i.id)||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>20)||!d.contact)return null;
 if(!['Razorpay','COD'].includes(r.method)||!Number.isInteger(r.amount)||r.amount<=0||!Number.isInteger(r.shipping)||r.shipping<0||r.shipping>r.amount)return null;
 const contact=Object.fromEntries(['buyerName','buyerEmail','buyerPhone','recipientName','addressLine1','addressLine2','deliveryCity','deliveryState','deliveryPin','deliveryCountry','deliveryNote','updatePreference','personalisation'].map(k=>[k,text(d.contact[k])]));
 const email=emailKey(contact.buyerEmail);if(!email)return null;
 contact.buyerEmail=email;
 const items=d.items.map(i=>({id:i.id,name:NAMES[i.id],quantity:i.quantity}));
 const physical=items.some(i=>i.id!=='little-reset');
 const digital=items.some(i=>i.id==='little-reset');
 const canceled=r.status==='cod_cancelled';
 const payment=r.method==='Razorpay'?'Paid':r.status==='cod_paid'?'COD paid':canceled?'COD cancelled':'COD pending';
 return {reference:r.reference,method:r.method,payment,status:r.status,amount:r.amount,shipping:r.shipping,discount:Number.isInteger(d.discount)&&d.discount>=0?d.discount:0,contact,items,physical,digital,canceled,paidAt:r.paid_at||'',createdAt:r.created_at,confirmedAt:r.confirmed_at,paymentId:r.payment_id||''};
}
export function publicOrder(o,d){
 let shipments=[];try{shipments=JSON.parse(d?.shipments||'[]')}catch{}
 if(!Array.isArray(shipments))shipments=[];
 const paid=o.payment==='Paid'||o.payment==='COD paid';
 const stage=o.canceled?'cancelled':!o.physical?'digital':d?.stage||'confirmed';
 return {reference:o.reference,items:o.items,amount:o.amount,shipping:o.shipping,discount:o.discount,method:o.method,payment:o.payment,paidAmount:paid?o.amount:0,amountDue:!o.canceled&&o.method==='COD'&&!paid?o.amount:0,confirmedAt:o.confirmedAt,stage,physical:o.physical,digital:o.digital&&paid&&!o.canceled,recipient:o.physical?o.contact.recipientName:'',deliveryAddress:o.physical?[o.contact.addressLine1,o.contact.addressLine2,o.contact.deliveryCity,o.contact.deliveryState,o.contact.deliveryPin,o.contact.deliveryCountry].filter(Boolean).join(', '):'',milestones:{packed:d?.packed_at||null,dispatched:d?.dispatched_at||null,outForDelivery:d?.out_for_delivery_at||null,delivered:d?.delivered_at||null},shipments:o.physical?shipments:[]};
}
// Never infer dispatch from AWB assignment, pickup scheduled, or label generation.
export function shipmentStage(label){
 const l=String(label||'').trim().toLowerCase().replace(/[_-]+/g,' ').replace(/\s+/g,' ');
 if(l==='delivered')return 'delivered';
 if(/^out for delivery(?:\b|$)/.test(l))return 'out_for_delivery';
 if(/^(?:shipped|picked up|in transit)(?:\b|$)/.test(l))return 'dispatched';
 if(/^(?:undelivered|delivery failed|rto|return to origin|lost|damaged|cancelled|canceled|delivery exception|misrouted)(?:\b|$)/.test(l))return 'exception';
 return null;
}
export function safeTrackUrl(url,awb){
 if(!/^[A-Za-z0-9_-]{3,60}$/.test(awb||''))return '';
 try{const u=new URL(url);if(u.protocol==='https:'&&!u.username&&!u.password&&['shiprocket.co','www.shiprocket.co','shiprocket.in','www.shiprocket.in','track.shiprocket.co','track.shiprocket.in'].includes(u.hostname))return u.href}catch{}
 return 'https://shiprocket.co/tracking/'+encodeURIComponent(awb);
}
export function parseTracking(data){
 if(!Array.isArray(data)||!data.length)return null;
 const shipments=[];let unknown=false;
 for(const e of data){
  const d=e?.tracking_data;
  if(!d||d.track_status!==1||!Array.isArray(d.shipment_track)||!d.shipment_track.length){unknown=true;continue}
  for(const s of d.shipment_track){
   const awb=String(s.awb_code||'').trim(),sid=Number(d.shipment_status);
   const idStage=[6,18,38,42,51].includes(sid)?'dispatched':sid===7?'delivered':sid===17?'out_for_delivery':[59,62,63].includes(sid)?'packing':[8,9,10,12,14,21,22,23,24,25,39,40,41,44,45,46,74,76,77,78].includes(sid)?'exception':null;
   const stage=s.return_awb_code&&sid===7?'exception':d.shipment_status!==''&&d.shipment_status!=null?idStage:shipmentStage(s.current_status);
   if(!stage||!/^[A-Za-z0-9_-]{3,60}$/.test(awb)){unknown=true;continue}
   const safeId=v=>/^\d{1,20}$/.test(String(v||''))?String(v):'';
   // Preserve only provider-verified, customer-relevant fields. Never retain rider/consignee/location payloads.
   if(!shipments.some(x=>x.awb===awb))shipments.push({awb,courier:text(s.courier_name).slice(0,80),stage,trackingUrl:safeTrackUrl(d.track_url,awb),shiprocketOrderId:safeId(s.order_id),shiprocketShipmentId:safeId(s.shipment_id),estimatedDelivery:text(s.edd||d.etd).slice(0,50)});
  }
 }
 if(!shipments.length)return null;
 const stages=shipments.map(s=>s.stage);
 const stage=stages.includes('exception')?'exception':unknown?null:stages.every(x=>x==='delivered')?'delivered':stages.every(x=>['out_for_delivery','delivered'].includes(x))?'out_for_delivery':stages.every(x=>['dispatched','out_for_delivery','delivered'].includes(x))?'dispatched':stages.every(x=>['packing','dispatched','out_for_delivery','delivered'].includes(x))?'packing':null;
 // Do not reveal a partly-known split shipment as completely delivered.
 return {stage,shipments,unknown};
}
export function nextStage(old,next){
 if(!next||!Object.hasOwn(STAGES,next)||old==='delivered')return old||'confirmed';
 if(next==='exception')return 'exception';
 if(old==='exception')return next; // recovery from a courier exception
 return (RANK[next]??-1)>=(RANK[old]??0)?next:old||'confirmed';
}
const rows=(pairs)=>pairs.map(([a,b])=>'<tr><td style="color:#735e58;padding:8px 0;border-bottom:1px solid #eadbd5">'+esc(a)+'</td><td align="right" style="padding:8px 0;border-bottom:1px solid #eadbd5;font-weight:600">'+esc(b)+'</td></tr>').join('');
export function emailContent(o,event,delivery){
 const publicData=publicOrder(o,delivery),customer=o.contact.buyerName||'there',stage=publicData.stage;
 const titles={confirmed:'Your What To Gift order is confirmed 🎀',packing:'A little happiness is being packed for you',dispatched:'Your gift is on its way!',out_for_delivery:'Your gift is out for delivery!',delivered:'Your gift has arrived!',exception:'An update on your What To Gift delivery'};
 const intros={confirmed:o.physical?'Thank you for shopping with us! We have received your order and will keep you updated.':'Thank you for shopping with us! Your digital gift is ready to download after verified payment.',packing:'We’re carefully preparing your gift.',dispatched:'Your shipment has been handed to the courier. Use the tracking details below.',out_for_delivery:'Your courier is out delivering your gift.',delivered:'Your courier reports that your order has been delivered.',exception:'The courier reports an issue with your delivery. Please check tracking or contact us for help.'};
 const subject=titles[event]||titles.confirmed;
 const detailPairs=[['Order ID',o.reference],['Order date',dateText(o.confirmedAt)||'See your order'],...o.items.map(i=>[i.name,'× '+i.quantity]),['Product subtotal',money(o.amount-o.shipping+o.discount)],...(o.discount?[['Discount','−'+money(o.discount)]]:[]),['Shipping',money(o.shipping)],['Total',money(o.amount)],['Payment method',o.method],['Payment status',o.payment],...(o.paymentId?[['Payment reference',o.paymentId]]:[]),...(o.contact.buyerPhone?[['Buyer mobile',o.contact.buyerPhone]]:[]),...(publicData.amountDue?[['Due on delivery',money(publicData.amountDue)]]:[])];
 const deliveryAddress=publicData.deliveryAddress;
 const trackRows=publicData.shipments.filter(s=>s.awb&&s.trackingUrl).map(s=>'<p style="margin:8px 0">'+esc(s.courier||'Courier')+' · AWB '+esc(s.awb)+'<br><a href="'+esc(s.trackingUrl)+'" style="color:#792f40">Track shipment</a></p>').join('');
 const support='Questions? Reply to this email at '+SENDER+'.';
 const textBody=['Hi '+customer+',',intros[event]||intros.confirmed,'',...detailPairs.map(([a,b])=>a+': '+b),...(deliveryAddress?['','Delivery to: '+publicData.recipient+', '+deliveryAddress,...(o.contact.deliveryNote?['Delivery note: '+o.contact.deliveryNote]:[])]:[]),...(o.contact.personalisation?['Gift message: '+o.contact.personalisation]:[]),...(publicData.shipments.length?['',...publicData.shipments.map(s=>(s.courier||'Courier')+' | AWB '+s.awb+' | '+s.trackingUrl)]:[]),'','My Orders: '+STORE+'/my-orders.html',...(publicData.digital?['Your digital product can be retrieved from My Orders.']:[]),'',support,'With love, Team What To Gift?™'].join('\n');
 const html='<div style="background:#fff9f2;padding:24px 10px;font:15px/1.6 Arial,sans-serif;color:#3c2928"><div style="max-width:610px;margin:auto;background:#fff;border:1px solid #eadbd5;border-radius:14px;overflow:hidden"><div style="padding:26px;background:#792f40;color:white;text-align:center"><strong style="font-size:25px;font-family:Georgia,serif">What To Gift?™</strong><br><span style="font-size:12px;letter-spacing:2px">THE GIFTING STORE</span></div><div style="padding:26px"><h1 style="font-family:Georgia,serif;font-size:26px;color:#792f40;line-height:1.2">'+esc(subject)+'</h1><p>Hi '+esc(customer)+',</p><p>'+esc(intros[event]||intros.confirmed)+'</p><p style="color:#792f40;font-weight:bold">'+esc(STAGES[stage]||(stage==='digital'?'Digital gift available':'Order update'))+'</p><table role="presentation" width="100%" cellpadding="0" cellspacing="0">'+rows(detailPairs)+'</table>'+(deliveryAddress?'<h2 style="font-size:17px;color:#792f40">Delivery details</h2><p>'+esc(publicData.recipient)+'<br>'+esc(deliveryAddress)+'</p>'+(o.contact.deliveryNote?'<p>Delivery note: '+esc(o.contact.deliveryNote)+'</p>':''):'')+(o.contact.personalisation?'<p>Gift message: '+esc(o.contact.personalisation)+'</p>':'')+trackRows+(publicData.digital?'<p>Open My Orders to retrieve your digital gift.</p>':'')+'<p style="margin-top:24px"><a href="'+STORE+'/my-orders.html" style="display:inline-block;background:#792f40;color:white;text-decoration:none;padding:11px 18px;border-radius:7px;font-weight:bold">View my order</a></p><p style="font-size:13px;color:#735e58">'+esc(support)+'</p><p>With love,<br><strong>Team What To Gift?™</strong></p></div><div style="padding:16px;background:#f4e1e2;text-align:center;color:#792f40;font-size:12px">Thoughtfully curated. Beautifully gifted.<br>shopwhattogift.in · @whattogift.tgs</div></div></div>';
 return {subject,textBody,html};
}
export function otpContent(code){
 return {subject:'Your What To Gift sign-in code',textBody:'Your one-time sign-in code is '+code+'. It expires in 10 minutes. Do not share this code. If you did not request it, ignore this email.',html:'<div style="font:15px/1.6 Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#fff9f2;color:#382323"><h1 style="color:#792f40">What To Gift?™</h1><p>Your one-time sign-in code is:</p><p style="font-size:34px;font-weight:bold;letter-spacing:8px;color:#792f40">'+esc(code)+'</p><p>Valid for 10 minutes. Do not share this code. If you didn’t request it, ignore this email.</p></div>'};
}
