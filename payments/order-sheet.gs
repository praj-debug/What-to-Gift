/** Bound or standalone Apps Script. Deploy as owner; no PII in logs or responses. */
const ORDERS_TAB='Website paid orders';
const HEADERS=['Order reference','Paid at (UTC)','Payment method','Payment status','Razorpay payment ID','Products & quantities','Product subtotal (₹)','New Year discount (₹)','Shipping collected (₹)','Total paid (₹)','Buyer full name','Buyer email','Buyer mobile / WhatsApp','Recipient name','Flat / house, building, street','Area / landmark','City','State','PIN code','Country','Delivery note','Preferred updates','Gifting message','Dispatch status','Courier','Tracking number','Dispatch date','Delivery date'];
const PRODUCT_NAMES={calendar:'2027 Desk Calendar — The Year I Become Her',futures:'Twelve Little Futures — 2027','little-reset':'The Little Reset — 2027'};
function sheetSettings(){
 const p=PropertiesService.getScriptProperties(),id=p.getProperty('WTG_SHEET_ID'),secret=p.getProperty('WTG_SHEET_HMAC_SECRET');
 if(!id||!secret||secret.length<32)throw new Error('Required script properties missing.');
 return {id,secret};
}
function initOrderTab(id){
 const book=SpreadsheetApp.openById(id);
 const sh=book.getSheetByName(ORDERS_TAB)||book.insertSheet(ORDERS_TAB);
 if(sh.getLastRow()===0){
  if(sh.getMaxColumns()<HEADERS.length)sh.insertColumnsAfter(sh.getMaxColumns(),HEADERS.length-sh.getMaxColumns());
  sh.getRange(1,1,1,HEADERS.length).setValues([HEADERS]).setBackground('#722F37').setFontColor('#FFFFFF').setFontWeight('bold').setWrap(true);
  sh.setFrozenRows(1);sh.setRowHeight(1,42);sh.getRange('G:J').setNumberFormat('₹#,##0.00');
  sh.getRange('K:W').setNumberFormat('@');sh.getRange('A:A').setNumberFormat('@');sh.getRange('E:E').setNumberFormat('@');
  sh.getRange('Z:Z').setNumberFormat('@');sh.setColumnWidths(1,HEADERS.length,150);
  sh.setColumnWidth(6,300);sh.setColumnWidth(15,320);sh.setColumnWidth(16,220);sh.setColumnWidth(21,220);
 }else{
  const headers=sh.getRange(1,1,1,HEADERS.length).getDisplayValues()[0];
  if(headers.join('|')!==HEADERS.join('|'))throw new Error('Unexpected order tab headers; refusing to overwrite.');
 }
 return sh;
}
function setupOrderSheet(){initOrderTab(sheetSettings().id);}
function result(ok,reference){return ContentService.createTextOutput(JSON.stringify(ok?{ok:true,reference}:{ok:false})).setMimeType(ContentService.MimeType.JSON);}
function hex(bytes){return bytes.map(x=>('0'+((x+256)%256).toString(16)).slice(-2)).join('');}
function safeEqual(a,b){if(typeof a!=='string'||a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;}
// Treat customer fields as text, including potential formula prefixes.
function cell(value){const s=String(value==null?'':value);return /^[\t\r\n\s]*[=+\-@]/.test(s)?"'"+s:s;}
function doPost(e){
 try{
  const settings=sheetSettings(),raw=e&&e.postData&&e.postData.contents;
  if(typeof raw!=='string'||raw.length>16000)return result(false);
  const body=JSON.parse(raw),stamp=body.timestamp,payload=body.payload;
  if(typeof stamp!=='string'||!/^\d{13}$/.test(stamp)||Math.abs(Date.now()-Number(stamp))>300000||typeof payload!=='string'||payload.length>12000)return result(false);
  const expected=hex(Utilities.computeHmacSha256Signature(stamp+'\n'+payload,settings.secret,Utilities.Charset.UTF_8));
  if(!safeEqual(body.signature,expected))return result(false);
  const o=JSON.parse(payload),c=o.contact;
  if(!o||!c||!/^[a-f0-9]{32}$/.test(o.reference)||!/^pay_[A-Za-z0-9]+$/.test(o.paymentId)||o.status!=='Paid'||o.method!=='Razorpay'||!Array.isArray(o.items)||!o.items.length||o.items.length>3||!o.items.every(i=>PRODUCT_NAMES[i.id]&&Number.isSafeInteger(i.quantity)&&i.quantity>0&&i.quantity<=20)||![o.amount,o.shipping,o.discount].every(x=>Number.isSafeInteger(x)&&x>=0)||o.amount<o.shipping)return result(false);
  const lock=LockService.getScriptLock();if(!lock.tryLock(10000))return result(false);
  try{
   const sh=initOrderTab(settings.id),last=sh.getLastRow();
   if(last>1&&sh.getRange(2,1,last-1,1).createTextFinder(o.reference).matchEntireCell(true).findNext())return result(true,o.reference);
   const physical=o.items.some(i=>i.id!=='little-reset');
   const row=[o.reference,cell(o.paidAt),o.method,o.status,o.paymentId,cell(o.items.map(i=>PRODUCT_NAMES[i.id]+' × '+i.quantity).join('; ')),(o.amount-o.shipping+o.discount)/100,o.discount/100,o.shipping/100,o.amount/100,cell(c.buyerName),cell(c.buyerEmail),cell(c.buyerPhone),cell(c.recipientName),cell(c.addressLine1),cell(c.addressLine2),cell(c.deliveryCity),cell(c.deliveryState),cell(c.deliveryPin),cell(c.deliveryCountry),cell(c.deliveryNote),cell(c.updatePreference),cell(c.personalisation),physical?'Pending dispatch':'Digital download','','','',''];
   sh.getRange(last+1,1,1,row.length).setValues([row]);SpreadsheetApp.flush();
   return result(true,o.reference);
  }finally{lock.releaseLock();}
 }catch{return result(false);}
}
