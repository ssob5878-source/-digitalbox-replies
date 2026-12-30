'use strict';
const DEFAULT_PRODUCTS=[{"id":"launch","title":"حقيبة انطلاق المشاريع الرقمية — LAUNCH Pro","price":39,"description":"خطة وأدوات عملية تساعدك على إطلاق مشروعك وتسعيره.","image":"./assets/launch.jpg"},{"id":"fabric-wholesale","title":"نظام إدارة وتسعير تجارة الأقمشة بالجملة","price":39,"description":"احسب تكلفة المتر واللفة وأرباح تجارة الأقمشة بدقة.","image":"./assets/fabric-wholesale.jpg"},{"id":"ecommerce-launch","title":"حقيبة إطلاق المتجر الإلكتروني الشاملة","price":35,"description":"أدوات عملية لإدارة المتجر والطلبات وخدمة العملاء.","image":"./assets/ecommerce-launch.jpg"},{"id":"smart-business-dashboard","title":"لوحة الأعمال الذكية ومتتبع التدفقات النقدية","price":29,"description":"لوحة أعمال لمتابعة الأداء والتدفقات النقدية.","image":"./assets/smart-business-dashboard.jpg"},{"id":"personal-finance-system","title":"نظام الإدارة المالية الشخصية الذكي","price":29,"description":"نظام تفاعلي لإدارة الميزانية والدخل والمصروفات.","image":"./assets/personal-finance-system.jpg"},{"id":"complete","title":"الحزمة الشاملة — Digital Box","price":99,"description":"المنتجات الرقمية الخمسة كاملة في حزمة واحدة موفّرة.","image":"./assets/complete.jpg"}];
const $=id=>document.getElementById(id);
const KEY='digitalbox_management_v3',LEGACY='digitalbox_whatsapp_replies_v1';
const STATES={pending:'بانتظار السداد',paid:'جاهز للتسليم',delivered:'تم التسليم',canceled:'ملغى',refunded:'مسترد'};
const money=c=>(c/100).toLocaleString('en-US',{maximumFractionDigits:2,minimumFractionDigits:c%100?2:0})+' ر.س';
const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const clone=x=>JSON.parse(JSON.stringify(x));
const dateKey=(date=new Date())=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
const localDate=t=>dateKey(new Date(t));
const formatDate=t=>new Date(t).toLocaleString('ar',{year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
const cents=v=>Math.round(Number(v)*100);
const validCents=v=>Number.isSafeInteger(v)&&v>0&&v<=10000000;
const validTime=v=>typeof v==='string'&&Number.isFinite(Date.parse(v));
const safeImage=v=>typeof v==='string'&&DEFAULT_PRODUCTS.some(p=>p.image===v);
const validLink=v=>{if(!v)return true;try{return ['https:','http:'].includes(new URL(v).protocol)}catch{return false}};
function seed(){
 let legacy={payment:'',links:{}};
 const previous=localStorage.getItem(LEGACY);if(previous!==null){const old=JSON.parse(previous);if(!old||typeof old.payment!=='string'||!old.links||typeof old.links!=='object'||Array.isArray(old.links))throw Error('تعذر قراءة بيانات الردود القديمة؛ لم يتم حذفها.');legacy=old}
 return {version:3,next:1,products:DEFAULT_PRODUCTS.map(p=>({...p,priceCents:cents(p.price)})),orders:[],settings:{payment:legacy.payment,links:{...legacy.links}}};
}
function validate(d){
 if(!d||d.version!==3||!Array.isArray(d.products)||!d.products.length||!Array.isArray(d.orders)||!Number.isSafeInteger(d.next)||d.next<1||!d.settings||typeof d.settings.payment!=='string'||!d.settings.links||typeof d.settings.links!=='object'||Array.isArray(d.settings.links))throw Error('النسخة غير صالحة');
 if(d.settings.invoice!==undefined&&!validInvoiceBrand(d.settings.invoice))throw Error('هوية فاتورة غير صالحة');
 const ids=new Set();for(const p of d.products){if(!p||typeof p.id!=='string'||!/^[a-z0-9][a-z0-9-]{0,99}$/.test(p.id)||ids.has(p.id)||typeof p.title!=='string'||!p.title.trim()||typeof p.description!=='string'||!validCents(p.priceCents)||!(p.image===''||safeImage(p.image)))throw Error('بيانات منتج غير صالحة');ids.add(p.id)}
 if(Object.values(d.settings.links).some(v=>typeof v!=='string'))throw Error('روابط غير صالحة');
 const orderIds=new Set();for(const o of d.orders){
  if(!o||typeof o.id!=='string'||!/^DB-[0-9]{4,}$/.test(o.id)||orderIds.has(o.id)||!ids.has(o.productId)||typeof o.title!=='string'||typeof o.customer!=='string'||!Object.hasOwn(STATES,o.state)||!validTime(o.createdAt)||!validCents(o.unitCents)||!Number.isInteger(o.quantity)||o.quantity<1||o.quantity>100||o.totalCents!==o.unitCents*o.quantity)throw Error('بيانات طلب غير صالحة');
  if(['paid','delivered','refunded'].includes(o.state)&&(!validTime(o.paidAt)||o.paidCents!==o.totalCents))throw Error('سداد غير صالح');
  if(['pending','canceled'].includes(o.state)&&(o.paidAt||o.paidCents))throw Error('حالة غير صالحة');
  if(o.state==='delivered'&&!validTime(o.deliveredAt))throw Error('تسليم غير صالح');
  if(o.deliveredAt&&(!['delivered','refunded'].includes(o.state)||!validTime(o.deliveredAt)||Date.parse(o.deliveredAt)<Date.parse(o.paidAt)))throw Error('تاريخ تسليم غير صالح');
  if(o.state==='refunded'&&!validTime(o.refundedAt))throw Error('استرداد غير صالح');
  if(o.state!=='refunded'&&o.refundedAt)throw Error('حالة استرداد غير صالحة');
  if(o.paidAt&&Date.parse(o.paidAt)<Date.parse(o.createdAt))throw Error('تاريخ سداد غير صالح');
  if(o.refundedAt&&Date.parse(o.refundedAt)<Date.parse(o.paidAt))throw Error('تاريخ استرداد غير صالح');
  if(o.invoice!==undefined&&(!['paid','delivered','refunded'].includes(o.state)||!validIssuedInvoice(o.invoice,o)))throw Error('فاتورة غير صالحة');
  orderIds.add(o.id)
 }
 return d;
}
let db=null,page='home',selected=null,photos=false,detailId=null,editId=null,timer;
let unlocked=false,submitBusy=false,commitBusy=false,sessionDeadline=0,idleTimer=null,unlockFailures=0,nextAttempt=0,restoreRaw=null;
const IDLE_MS=5*60*1000;
const normPass=v=>/^[0-9٠-٩۰-۹]+$/.test(v)?v.replace(/[٠-٩]/g,x=>String(x.charCodeAt(0)-1632)).replace(/[۰-۹]/g,x=>String(x.charCodeAt(0)-1776)):v;
const isUnlocked=()=>unlocked&&SecureStore.active();
function readLegacy(){const raw=localStorage.getItem(KEY);return raw!==null?validate(JSON.parse(raw)):validate(seed())}
function clearLegacy(){localStorage.removeItem(KEY);localStorage.removeItem(LEGACY)}
function toast(t){if(!isUnlocked())return;$('status').textContent=t;$('status').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('status').hidden=true,4000)}
async function commit(fn){
 if(!isUnlocked()||commitBusy)return false;
 commitBusy=true;const token=SecureStore.token();
 try{
  const next=await SecureStore.mutate(fn,validate);
  if(!isUnlocked()||SecureStore.token()!==token)return false;
  db=next;renderAll();return true;
 }catch(e){if(isUnlocked())alert(e.message||'تعذر حفظ التغيير. لم يُسجل الطلب.');return false}
 finally{commitBusy=false}
}
function product(id=selected){return db?.products.find(p=>p.id===id)}
function order(id=detailId){return db?.orders.find(o=>o.id===id)}
function createId(d){let id;do{id='DB-'+String(d.next++).padStart(4,'0')}while(d.orders.some(o=>o.id===id));return id}
function paid(o){return o.state==='paid'||o.state==='delivered'}
function net(period){
 return db.orders.reduce((sum,o)=>sum+(o.paidAt&&localDate(o.paidAt).startsWith(period)?o.paidCents:0)-(o.refundedAt&&localDate(o.refundedAt).startsWith(period)?o.paidCents:0),0);
}
function orderCard(o){return '<button class="order-card" data-order="'+esc(o.id)+'"><div class="order-heading"><div><h3>'+esc(o.title)+'</h3><p class="muted">'+esc(o.id)+(o.customer?' · '+esc(o.customer):'')+'</p></div><span class="badge '+o.state+'">'+STATES[o.state]+'</span></div><div class="meta"><span>'+esc(formatDate(o.createdAt))+' · '+o.quantity+' وحدة</span><strong>'+money(o.totalCents)+'</strong></div></button>'}
function empty(t){return '<div class="empty">'+esc(t)+'</div>'}
function sortedOrders(){return [...db.orders].sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||b.id.localeCompare(a.id))}
function renderHome(){
 const today=dateKey();$('today-label').textContent=new Date().toLocaleDateString('ar',{weekday:'long',day:'numeric',month:'long'});
 $('today-total').textContent=(net(today)/100).toLocaleString('en-US',{maximumFractionDigits:2});
 $('month-total').textContent=money(net(today.slice(0,7)));$('paid-count').textContent=db.orders.filter(paid).length;
 $('pending-count').textContent=db.orders.filter(o=>o.state==='pending').length;$('ready-count').textContent=db.orders.filter(o=>o.state==='paid').length;
 $('recent-orders').innerHTML=sortedOrders().slice(0,3).map(orderCard).join('')||empty('ما عندك طلبات مسجلة بعد.');
 const perf=db.products.map(p=>({p,qty:db.orders.filter(o=>o.productId===p.id&&paid(o)).reduce((s,o)=>s+o.quantity,0),sum:db.orders.filter(o=>o.productId===p.id&&paid(o)).reduce((s,o)=>s+o.paidCents,0)})).sort((a,b)=>b.sum-a.sum);
 $('product-performance').innerHTML=perf.map(({p,qty,sum})=>'<div class="item-row"><div><h3>'+esc(p.title)+'</h3><p class="muted">'+qty+' مباعة</p></div><b>'+money(sum)+'</b></div>').join('');
}
function renderOrders(){
 const q=$('search').value.toLowerCase().trim(),state=$('filter').value;
 $('order-list').innerHTML=sortedOrders().filter(o=>(state==='all'||o.state===state)&&[o.id,o.title,o.customer,localDate(o.createdAt)].join(' ').toLowerCase().includes(q)).map(orderCard).join('')||empty('لا توجد طلبات مطابقة.');
}
function renderCatalog(){
 $('catalog-list').innerHTML=db.products.map(p=>{
  const qty=db.orders.filter(o=>o.productId===p.id&&paid(o)).reduce((s,o)=>s+o.quantity,0);
  return '<div class="panel catalog-item"><div><h3>'+esc(p.title)+'</h3><p><b>'+money(p.priceCents)+'</b> · <span class="muted">'+qty+' مباعة</span></p><p class="muted">متاح بلا حد · '+(db.settings.links[p.id]?.trim()?'رابط محفوظ':'بدون رابط تسليم')+'</p></div><button class="small" data-edit="'+esc(p.id)+'">تعديل</button></div>'
 }).join('')
}
function renderProducts(){
 if(!product())selected=db.products[0].id;
 $('products').innerHTML=db.products.map(p=>'<button class="product" type="button" data-select="'+esc(p.id)+'" aria-pressed="'+(p.id===selected)+'">'+(photos&&safeImage(p.image)?'<img loading="lazy" decoding="async" src="'+esc(p.image)+'" alt="">':'')+'<b>'+esc(p.title)+'</b><span>'+money(p.priceCents)+'</span></button>').join('');
 renderSelected(false);
}
function renderSelected(reset=true){
 const p=product();$('selected-title').textContent=p.title;$('selected-price').textContent=money(p.priceCents);$('selected-description').textContent=p.description;
 const img=$('selected-image');img.hidden=!(photos&&safeImage(p.image));if(!img.hidden)img.src=p.image;else img.removeAttribute('src');
 $('download-image').hidden=!safeImage(p.image);if(! $('download-image').hidden){$('download-image').href=p.image;$('download-image').download='DigitalBox-'+p.id+'.jpg'}
 if(reset||!$('unit-price').value)$('unit-price').value=p.priceCents/100;
 for(const b of $('products').children)b.setAttribute('aria-pressed',String(b.dataset.select===p.id));
 updateDraft();
}
function updateDraft(){const qty=Number($('quantity').value),unit=cents($('unit-price').value);$('draft-total').textContent=Number.isInteger(qty)&&qty>=1&&qty<=100&&validCents(unit)?money(qty*unit):'—'}
function offerText(){
 const bundle=product('complete');if(!bundle)return '';
 const singles=DEFAULT_PRODUCTS.filter(p=>p.id!=='complete').map(p=>product(p.id)).filter(Boolean),sum=singles.reduce((s,p)=>s+p.priceCents,0),saving=sum-bundle.priceCents;
 return 'يا هلا بك في Digital Box 🌟\n\nنسعد بأن نقدم لك الحزمة الشاملة — خمس حقائب وأنظمة رقمية.\nسعر الحزمة: '+money(bundle.priceCents)+(saving>0?'\nالسعر منفردًا: '+money(sum)+'\nالتوفير: '+money(saving):'')+'\n\nهل ترغب في اعتماد الحزمة الشاملة؟';
}
function renderSettings(){
 $('payment').value=db.settings.payment;
 $('link-fields').innerHTML=db.products.map(p=>'<div class="field"><label for="link-'+esc(p.id)+'">'+esc(p.title)+'</label><input id="link-'+esc(p.id)+'" data-link="'+esc(p.id)+'" type="text" value="'+esc(db.settings.links[p.id]||'')+'" placeholder="رابط التحميل"></div>').join('')

 renderInvoiceSettings();
 $('legacy-recover').hidden=!db.legacyRecovery;
}
function renderAll(){if(!isUnlocked())return;renderHome();renderProducts();renderOrders();renderCatalog();$('offer-text').textContent=offerText();if(page==='settings')renderSettings();if(detailId&&$('order-dialog').open)renderDetail()}
function navigate(tab){
 page=tab;for(const el of document.querySelectorAll('.page'))el.hidden=el.id!==tab;
 for(const b of document.querySelectorAll('nav button')){if(b.dataset.page===tab)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current')}
 if(tab==='settings')renderSettings();if(tab==='home')renderHome();if(tab==='orders')renderOrders();
 window.scrollTo(0,0);
}
function openDetail(id){detailId=id;renderDetail();if(!$('order-dialog').open)$('order-dialog').showModal()}
function closeDetail(){$('order-dialog').close();detailId=null}
function orderMessage(o){return 'أهلًا وسهلًا بك في متجر Digital Box 📦✨\n\n📋 تفاصيل الطلب '+o.id+'\nالمنتج: '+o.title+'\nالعدد: '+o.quantity+'\nالمبلغ: '+money(o.totalCents)+'\n\nلإتمام طلبك، تفضل بالتحويل إلى:\n'+(db.settings.payment.trim()||'[بيانات التحويل]')+'\n\nبعد التحويل أرسل صورة الإيصال. سنرسل رابط التحميل بعد تأكيد السداد.\n\nيسعدنا خدمتك 🤝'}
function deliveryMessage(o){return 'تم تأكيد السداد بنجاح ✅\n\nشكرًا لثقتك بمتجر Digital Box.\nرقم الطلب: '+o.id+'\n📦 المنتج: '+o.title+'\n\n🔗 رابط تحميل ملفات المنتج:\n'+(db.settings.links[o.productId]?.trim()||'[رابط التحميل]')+'\n\nننصحك بحفظ نسخة من الملفات على جهازك. يسعدنا مساعدتك إذا احتجت أي دعم.\nنتمنى لك تجربة موفقة ✨'}
function messagePanel(kind,title,message,p){return '<div class="detail-section"><h3>'+title+'</h3><div class="actions"><button class="action green" data-share-kind="'+kind+'" data-method="wa">فتح واتساب بالرسالة</button><button class="action" data-share-kind="'+kind+'" data-method="copy">نسخ النص</button>'+(safeImage(p?.image)?'<button class="action" data-share-kind="'+kind+'" data-method="image">النص والصورة</button>':'')+'</div><details><summary>معاينة الرسالة</summary><textarea readonly aria-label="معاينة الرسالة">'+esc(message)+'</textarea></details></div>'}
function renderDetail(){
 const o=order();if(!o){if($('order-dialog').open)closeDetail();return}
 const p=product(o.productId);
 let html='<span class="badge '+o.state+'">'+STATES[o.state]+'</span><h3 style="margin-top:10px">'+esc(o.title)+'</h3><p class="detail-meta">'+esc(o.id)+' · '+esc(formatDate(o.createdAt))+(o.customer?' · '+esc(o.customer):'')+'</p><div class="detail-total"><span>'+o.quantity+' × '+money(o.unitCents)+'</span><strong>'+money(o.totalCents)+'</strong></div>';
 if(o.state==='pending')html+=messagePanel('order','تأكيد الطلب والتحويل',orderMessage(o),p)+'<div class="detail-section"><p class="muted">بعد التحقق من وصول كامل المبلغ إلى حسابك، أكّد السداد.</p><button class="action gold full" data-transition="paid">✓ تأكيد استلام '+money(o.totalCents)+'</button><button class="action danger full" data-transition="canceled">إلغاء الطلب</button></div>';
 else if(paid(o)){
 html+='<p class="detail-meta">استلام المبلغ: '+esc(formatDate(o.paidAt))+'</p>'+messagePanel('delivery','تسليم المنتج بعد السداد',deliveryMessage(o),p);
 if(o.state==='paid')html+='<div class="detail-section"><button class="action gold full" data-transition="delivered">✓ تأكيد إرسال المنتج للعميل</button><p class="muted hint">بعد إرسال الرابط فعليًا في واتساب.</p></div>';
 else html+='<p class="detail-meta">تم التسليم: '+esc(formatDate(o.deliveredAt))+'</p>';
 html+='<div class="invoice-section"><h3>فاتورة المبيعات</h3><p class="muted">فاتورة PDF بالمبلغ المستلم وبيانات هذا الطلب.</p><button class="action gold full" data-invoice="'+esc(o.id)+'">'+(o.invoice?'عرض الفاتورة ومشاركتها':'إصدار فاتورة PDF')+'</button></div>';
 html+='<button class="action danger full" data-transition="refunded">تسجيل استرداد كامل المبلغ</button>';
 }else if(o.state==='refunded'){html+='<p class="muted">استرداد المبلغ: '+esc(formatDate(o.refundedAt))+'</p>';if(o.invoice)html+='<button class="action full" data-invoice="'+esc(o.id)+'">عرض الفاتورة المستردة</button>';}
 $('detail').innerHTML=html;
}
async function transition(next){
 const o=order();if(!o)return;
 const allowed={pending:['paid','canceled'],paid:['delivered','refunded'],delivered:['refunded']};
 if(!allowed[o.state]?.includes(next))return;
 const prompts={paid:'هل تحققت من استلام كامل مبلغ '+money(o.totalCents)+'؟',canceled:'إلغاء هذا الطلب غير المدفوع؟',delivered:'هل أرسلت رابط المنتج للعميل فعليًا؟',refunded:'هل أعدت كامل مبلغ '+money(o.totalCents)+' للعميل؟'};
 if(!confirm(prompts[next]))return;
 const now=new Date().toISOString(),id=o.id,expected=o.state;
 if(await commit(d=>{
   const r=d.orders.find(x=>x.id===id);if(!r||r.state!==expected)throw Error('تغيرت حالة الطلب مسبقًا. أعد فتحه.');
   if(next==='delivered'&&!d.settings.links[r.productId]?.trim())throw Error('احفظ رابط التحميل أولًا.');
   r.state=next;if(next==='paid'){r.paidAt=now;r.paidCents=r.totalCents}
   if(next==='delivered')r.deliveredAt=now;if(next==='refunded')r.refundedAt=now;
 }))toast(next==='paid'?'تم تسجيل المبيعات بنجاح.':'تم تحديث حالة الطلب.');
}
function openProduct(id){
 editId=id;const p=id?product(id):null;$('product-title').textContent=p?'تعديل المنتج':'إضافة منتج';
 $('edit-title').value=p?.title||'';$('edit-price').value=p?p.priceCents/100:'';$('edit-description').value=p?.description||'';$('edit-link').value=p?db.settings.links[id]||'':'';
 $('product-dialog').showModal();
}
function redirectSettings(){closeDetail();navigate('settings')}
function ready(kind,o){
 if(kind==='order'&&!db.settings.payment.trim()){if(confirm('أضف بيانات التحويل أولًا. فتح الإعدادات؟'))redirectSettings();return false}
 if(kind==='delivery'&&(!paid(o)||!db.settings.links[o.productId]?.trim())){if(confirm('احفظ رابط التسليم أولًا. فتح الإعدادات؟'))redirectSettings();return false}
 return true
}
async function copyText(text){
 if(!isUnlocked())return false;
 try{if(navigator.clipboard&&isSecureContext){await navigator.clipboard.writeText(text);toast('تم نسخ النص.');return true}}catch{}
 const ta=document.createElement('textarea');ta.value=text;ta.style.cssText='position:fixed;top:0;left:0;opacity:.01';const parent=$('order-dialog').open?$('order-dialog'):document.body;parent.append(ta);ta.focus();ta.select();let ok=false;try{ok=document.execCommand('copy')}catch{}ta.remove();if(ok)toast('تم نسخ النص.');else alert('تعذر النسخ. استخدم معاينة الرسالة للنسخ يدويًا.');return ok
}
const imageFiles=new Map(),imageTasks=new Map();
function prepareImage(p){
 if(!safeImage(p?.image))return Promise.resolve(null);
 if(imageFiles.has(p.id))return Promise.resolve(imageFiles.get(p.id));
 if(imageTasks.has(p.id))return imageTasks.get(p.id);
 const task=fetch(p.image).then(async r=>{if(!r.ok)throw Error();const file=new File([await r.blob()],'DigitalBox-'+p.id+'.jpg',{type:'image/jpeg'});imageFiles.set(p.id,file);return file}).catch(()=>null).finally(()=>imageTasks.delete(p.id));
 imageTasks.set(p.id,task);return task
}
async function shareImage(p,text){
 if(!isUnlocked())return;const token=SecureStore.token();
 if(!safeImage(p?.image)||!navigator.share||!navigator.canShare){await copyText(text);alert('انسخ النص وأرفق صورة المنتج يدويًا من تبويب الردود.');return}
 const f=imageFiles.get(p.id)||await prepareImage(p);if(!isUnlocked()||SecureStore.token()!==token)return;
 if(!f||!navigator.canShare({files:[f]})){await copyText(text);alert('مشاركة الصورة غير مدعومة على هذا الجهاز.');return}
 if(navigator.userActivation&&!navigator.userActivation.isActive){alert('الصورة جاهزة. اضغط «النص والصورة» مرة ثانية.');return}
 try{await navigator.share({files:[f],text})}catch(e){if(e.name!=='AbortError'){await copyText(text);alert('تمت محاولة نسخ النص؛ أرفق الصورة يدويًا.')}} 
}
function whatsapp(text){if(!isUnlocked())return;location.href='https://wa.me/?text='+encodeURIComponent(text)}
function doShare(kind,method){
 const o=order();if(!o||!ready(kind,o))return;
 const text=kind==='order'?orderMessage(o):deliveryMessage(o);
 if(method==='wa')whatsapp(text);else if(method==='copy')copyText(text);else shareImage(product(o.productId),text)
}
function download(name,text,type){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500)}
function backup(){if(commitBusy||submitBusy){alert('انتظر اكتمال حفظ البيانات أولًا.');return}try{download('DigitalBox-encrypted-'+dateKey()+'.dbx.json',SecureStore.encryptedBackup(),'application/json')}catch(e){alert(e.message||'تعذر تنزيل النسخة المشفرة.')}}
function csv(){
 if(!isUnlocked()||!confirm('ملف CSV غير مشفر وقد يحتوي أسماء العملاء والمبالغ. هل تريد تصديره؟'))return;
 const rows=[['رقم الطلب','تاريخ الطلب','المنتج','العميل','العدد','سعر الوحدة','الإجمالي','الحالة','تاريخ السداد','تاريخ الاسترداد','تاريخ التسليم','المبلغ المستلم','المبلغ المسترد'],...sortedOrders().map(o=>[o.id,o.createdAt,o.title,o.customer,o.quantity,o.unitCents/100,o.totalCents/100,STATES[o.state],o.paidAt||'',o.refundedAt||'',o.deliveredAt||'',(o.paidCents||0)/100,o.refundedAt?o.paidCents/100:0])];
 const field=v=>'"'+String(v??'').replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"';
 download('DigitalBox-orders-'+dateKey()+'.csv','\uFEFF'+rows.map(r=>r.map(field).join(',')).join('\r\n'),'text/csv;charset=utf-8')
}
$('order-form').onsubmit=async e=>{
 e.preventDefault();if(!isUnlocked()||commitBusy)return;const qty=Number($('quantity').value),unit=cents($('unit-price').value),p=product(),customer=$('customer').value.trim();if(!Number.isInteger(qty)||qty<1||qty>100||!validCents(unit)||!p)return;
 let id;if(await commit(d=>{if(!d.products.some(x=>x.id===p.id))throw Error('المنتج لم يعد موجودًا');id=createId(d);d.orders.push({id,productId:p.id,title:p.title,customer,quantity:qty,unitCents:unit,totalCents:qty*unit,state:'pending',createdAt:new Date().toISOString(),paidCents:0})})){
  $('customer').value='';$('quantity').value=1;renderSelected(true);navigate('orders');$('filter').value='all';$('search').value='';renderOrders();openDetail(id);
 }
};
$('product-form').onsubmit=async e=>{
 e.preventDefault();if(!isUnlocked()||commitBusy)return;const title=$('edit-title').value.trim(),priceCents=cents($('edit-price').value),description=$('edit-description').value.trim(),link=$('edit-link').value.trim(),id=editId;
 if(!title||!validCents(priceCents)||!validLink(link)){alert('تحقق من اسم المنتج والسعر ورابط التحميل.');return}
 if(await commit(d=>{
   let p=id?d.products.find(x=>x.id===id):null;
   if(id&&!p)throw Error('المنتج غير موجود.');
   if(!p){p={id:'custom-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),image:''};d.products.push(p)}
   Object.assign(p,{title,priceCents,description});d.settings.links[p.id]=link;
 })){$('product-dialog').close();renderSelected(true);toast('تم حفظ المنتج.')}
};
$('settings-form').onsubmit=async e=>{
 e.preventDefault();if(!isUnlocked()||commitBusy)return;const payment=$('payment').value,links={};for(const input of document.querySelectorAll('[data-link]')){const v=input.value.trim(),id=input.dataset.link;if(v!==db.settings.links[id]&&!validLink(v)){alert('تحقق من رابط تحميل المنتج؛ يجب أن يبدأ بـ https:// أو http://');input.focus();return}links[id]=v}
 if(await commit(d=>{d.settings.payment=payment;Object.assign(d.settings.links,links)}))toast('تم حفظ الإعدادات على هذا الجهاز.');
};
$('restore').onchange=async e=>{
 const file=e.target.files?.[0];if(!file||!isUnlocked())return;const token=SecureStore.token();
 try{
  if(file.size>20*1024*1024)throw Error('النسخة كبيرة جدًا');
  const rawFile=await file.text();if(!isUnlocked()||SecureStore.token()!==token)return;
  if(SecureStore.isEncrypted(rawFile)){restoreRaw=rawFile;$('restore-pass').value='';$('restore-message').textContent='';$('restore-dialog').showModal();return}
  const d=validate(JSON.parse(rawFile));
  if(!confirm('هذه نسخة قديمة غير مشفرة. هل تريد استعادتها وتشفيرها داخل التطبيق؟ ستظل النسخة الأصلية على جهازك غير مشفرة.'))return;
  if(await commit(()=>d)){selected=db.products[0].id;renderAll();renderSelected(true);toast('تمت استعادة النسخة وتشفيرها.')}
 }catch(err){alert('تعذرت الاستعادة: '+err.message)}finally{e.target.value=''}
};
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b||!isUnlocked())return;
 if(b.dataset.page)navigate(b.dataset.page);
 if(b.dataset.order)openDetail(b.dataset.order);
 if(b.dataset.select){selected=b.dataset.select;renderSelected(true)}
 if(b.dataset.edit)openProduct(b.dataset.edit);
 if(b.dataset.transition)transition(b.dataset.transition);
 if(b.dataset.invoice)showInvoice(b.dataset.invoice);
 if(b.dataset.shareKind)doShare(b.dataset.shareKind,b.dataset.method);
});
$('close-detail').onclick=closeDetail;$('order-dialog').addEventListener('close',()=>{detailId=null});
$('close-product').onclick=()=>$('product-dialog').close();
$('add-product').onclick=()=>openProduct(null);
$('show-photos').onclick=()=>{photos=!photos;$('show-photos').textContent=photos?'إخفاء الصور':'عرض الصور';renderProducts()};
$('new-order-home').onclick=$('new-order-list').onclick=()=>{navigate('replies');renderSelected(true)};
$('all-orders').onclick=()=>{$('filter').value='all';$('search').value='';navigate('orders')};
$('pending-shortcut').onclick=()=>{$('filter').value='pending';$('search').value='';navigate('orders')};
$('paid-shortcut').onclick=()=>{$('filter').value='paid';$('search').value='';navigate('orders')};
$('catalog-shortcut').onclick=()=>navigate('catalog');
$('filter').onchange=$('search').oninput=renderOrders;$('quantity').oninput=$('unit-price').oninput=updateDraft;
$('offer-wa').onclick=()=>whatsapp(offerText());$('offer-copy').onclick=()=>copyText(offerText());$('offer-share').onclick=()=>shareImage(product('complete'),offerText());
$('backup').onclick=backup;$('export').onclick=csv;
window.addEventListener('storage',e=>{if(e.key===SecureStore.STORAGE||e.key===null||e.key===KEY||e.key===LEGACY){if(isUnlocked())lockApp('تغير السجل في نافذة أخرى. افتحه مجددًا.');else refreshGate();}});
let deferredInstall;
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferredInstall=e});
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('install').hidden=true;
window.addEventListener('appinstalled',()=>{$('install').hidden=true});
$('install').onclick=async()=>{if(deferredInstall){await deferredInstall.prompt();deferredInstall=null}else toast('من قائمة المتصفح اختر تثبيت التطبيق أو إضافة إلى الشاشة الرئيسية.')};
if('serviceWorker' in navigator){
 navigator.serviceWorker.addEventListener('message',e=>{if(e.data?.type==='PHOTOS_READY')$('offline-status').textContent=e.data.complete?'جاهز للعمل دون إنترنت':'الإدارة متاحة دون إنترنت؛ الصور بحسب التحميل'});
 navigator.serviceWorker.register('./sw.js').then(async()=>{const reg=await navigator.serviceWorker.ready;$('offline-status').textContent='الإدارة متاحة دون إنترنت';reg.active?.postMessage({type:'CACHE_PHOTOS'});reg.update().catch(()=>{})}).catch(()=>{$('offline-status').textContent='الحفظ محلي؛ لم يكتمل التثبيت'});
}
initInvoice();initVaultUI();


// ---- PIN / passphrase gate, activity timer and secure recovery ----
function refreshGate(message=''){
 let exists=false;
 try{exists=SecureStore.exists()}catch{message='التخزين المحلي غير متاح. افتح التطبيق في متصفح يسمح بالتخزين.'}
 $('vault-heading').textContent=exists?'فتح إدارة الطلبات':'تأمين إدارة الطلبات';
 $('vault-subtitle').textContent=exists?'Digital Box · السجل مقفل':'Digital Box · تشفير بياناتك الحالية';
 $('vault-submit').textContent=exists?'فتح التطبيق':'تفعيل الحماية';
 $('vault-confirm-field').hidden=exists;$('vault-confirm').required=!exists;
 $('vault-pass').autocomplete=exists?'current-password':'new-password';
 $('vault-backup').hidden=!exists;
 $('vault-hint').textContent=exists?'القفل التلقائي بعد 5 دقائق. لا يمكن استرداد الرمز إذا نسيته.':'اختر 8 أرقام عشوائية على الأقل أو عبارة مرور قوية من 12 حرفًا فأكثر. أغلق أي نسخة قديمة مفتوحة أولًا. سنشفّر بياناتك الحالية قبل إزالة التخزين القديم.';
 if(!SecureStore.cryptoReady()){message='التشفير غير متاح. استخدم متصفحًا حديثًا عبر HTTPS.';$('vault-submit').disabled=true}
 else $('vault-submit').disabled=submitBusy;
 $('vault-message').textContent=message;
}
function updateActivity(){
 if(!isUnlocked())return;
 sessionDeadline=Date.now()+IDLE_MS;clearTimeout(idleTimer);idleTimer=setTimeout(checkIdle,IDLE_MS);
}
function checkIdle(){
 if(!isUnlocked())return;
 const rest=sessionDeadline-Date.now();if(rest<=0)lockApp('تم القفل تلقائيًا بعد 5 دقائق من عدم الاستخدام.');else{clearTimeout(idleTimer);idleTimer=setTimeout(checkIdle,rest)}
}
function clearPrivateUI(){
 // Do not leave rendered values, invoice data, or draft objects behind a visual overlay.
 for(const name of ['recent-orders','product-performance','order-list','catalog-list','products','detail','link-fields','selected-title','selected-price','selected-description','offer-text','draft-total','today-total','month-total','paid-count','pending-count','ready-count','invoice-progress','restore-message','change-message']){
  const el=$(name);if(el)el.textContent='';
 }
 for(const name of ['payment','customer','quantity','unit-price','search','edit-title','edit-price','edit-description','edit-link','invoice-seller','invoice-phone','invoice-logo','invoice-stamp','restore','restore-pass','old-pass','new-pass','new-confirm']){
  const el=$(name);if(el)el.value='';
 }
 for(const name of ['selected-image','invoice-logo-preview','invoice-stamp-preview']){
  const el=$(name);if(el){el.removeAttribute('src');el.hidden=true;el.alt=''}
 }
 $('download-image').removeAttribute('href');$('download-image').hidden=true;
 $('invoice-canvas').getContext('2d')?.clearRect(0,0,$('invoice-canvas').width,$('invoice-canvas').height);
 for(const key of ['invoice-share','invoice-download','invoice-print'])$(key).disabled=true;
 invoiceDraft={...DEFAULT_INVOICE_BRAND};invoiceFile=null;invoiceTicket++;
 restoreRaw=null;detailId=null;editId=null;selected=null;db=null;
}
function lockApp(reason='تم قفل التطبيق.'){
 if(!unlocked&&!SecureStore.active())return;
 unlocked=false;SecureStore.lock();clearTimeout(idleTimer);
 $('app-main').hidden=$('app-nav').hidden=true;
 for(const id of ['order-dialog','product-dialog','invoice-dialog','restore-dialog','change-dialog'])if($(id).open)$(id).close();
 clearPrivateUI();$('status').hidden=true;$('status').textContent='';clearTimeout(timer);
 $('vault-gate').hidden=false;$('vault-pass').value=$('vault-confirm').value='';
 refreshGate(reason);$('vault-pass').focus();
}
function openApp(data){
 db=data;unlocked=true;selected=db.products[0].id;photos=false;detailId=null;editId=null;page='home';
 $('customer').value='';$('quantity').value='1';$('unit-price').value='';$('filter').value='all';$('search').value='';$('show-photos').textContent='عرض الصور';
 $('invoice-logo-preview').hidden=false;$('invoice-logo-preview').alt='شعار المتجر';$('invoice-stamp-preview').alt='الختم';
 $('vault-gate').hidden=true;$('app-main').hidden=$('app-nav').hidden=false;
 renderAll();renderSelected(true);navigate('home');updateActivity();
}
function verifyLegacyResidue(data){
 // Normal migration removes both keys. If an older tab or interrupted migration left a copy,
 // remove it only when it demonstrably matches the decrypted data; do not discard divergent data.
 const latest=localStorage.getItem(KEY),legacy=localStorage.getItem(LEGACY);
 if(latest===null&&legacy===null)return true;
 let matches=false;
 try{
  if(latest!==null){matches=JSON.stringify(validate(JSON.parse(latest)))===JSON.stringify(data)}
  else {const old=JSON.parse(legacy);matches=old?.payment===data.settings.payment&&JSON.stringify(old?.links)===JSON.stringify(data.settings.links)}
 }catch{}
 if(matches){clearLegacy();return true}
 return false;
}
function initVaultUI(){
 refreshGate();
 $('vault-form').onsubmit=async e=>{
  e.preventDefault();if(submitBusy||Date.now()<nextAttempt)return;
  const pass=normPass($('vault-pass').value),confirmPass=normPass($('vault-confirm').value);$('vault-pass').value=$('vault-confirm').value='';
  let exists;
  try{exists=SecureStore.exists()}catch{refreshGate('تعذر الوصول إلى التخزين المحلي.');return}
  if(!exists&&(!SecureStore.validPass(pass)||pass!==confirmPass)){refreshGate(pass!==confirmPass?'رمزا المرور غير متطابقين.':'اختر 8 أرقام عشوائية على الأقل أو عبارة مرور من 12 حرفًا.');return}
  submitBusy=true;$('vault-submit').disabled=true;$('vault-message').textContent=exists?'جاري فتح السجل المشفر…':'جاري تشفير البيانات والتحقق منها…';
  try{
   // Capture the exact legacy records, and only remove them if unchanged.
   const beforeKey=localStorage.getItem(KEY),beforeLegacy=localStorage.getItem(LEGACY);
   const data=exists?await SecureStore.unlock(pass,validate):await SecureStore.create(pass,readLegacy,validate,()=>{
    if(localStorage.getItem(KEY)===beforeKey&&localStorage.getItem(LEGACY)===beforeLegacy)clearLegacy()
   });
   if(!verifyLegacyResidue(data)){
    // Preserve a divergent plaintext old copy by encrypting it before cleanup.
    const oldKey=localStorage.getItem(KEY),oldLegacy=localStorage.getItem(LEGACY);
    if(!confirm('وجدت بيانات من نسخة قديمة مفتوحة في نافذة أخرى. سنحفظ نسخة استرداد مشفرة منها داخل السجل قبل إزالة النسخة غير المشفرة. هل تتابع؟')){SecureStore.lock();throw Error('أغلق النوافذ القديمة ثم أعد فتح التطبيق لإكمال الحماية.')}
    const recovered=await SecureStore.mutate(d=>{d.legacyRecovery={savedAt:new Date().toISOString(),database:oldKey,replies:oldLegacy};return d},validate);
    if(localStorage.getItem(KEY)!==oldKey||localStorage.getItem(LEGACY)!==oldLegacy){SecureStore.lock();throw Error('تغيرت البيانات القديمة. أغلق النوافذ القديمة ثم أعد المحاولة.')}
    clearLegacy();unlockFailures=0;openApp(recovered);toast('حُفظت نسخة استرداد قديمة داخل النسخة الاحتياطية المشفرة.');return
   }
   unlockFailures=0;nextAttempt=0;openApp(data);if(!exists)toast('تم تشفير البيانات والتحقق منها بنجاح.');
  }catch(err){SecureStore.lock();if(exists){unlockFailures++;nextAttempt=Date.now()+Math.min(10000,1000*unlockFailures);setTimeout(()=>{if(!isUnlocked())$('vault-pass').focus()},Math.min(10000,1000*unlockFailures))}refreshGate(err.message||'تعذر فتح السجل. لم نحذف البيانات القديمة.')}
  finally{submitBusy=false;if(!isUnlocked())$('vault-submit').disabled=!SecureStore.cryptoReady()}
 };
 $('vault-backup').onclick=backup;$('lock-now').onclick=()=>lockApp();
 for(const type of ['pointerdown','keydown','input','wheel','touchstart'])document.addEventListener(type,e=>{if(e.isTrusted&&isUnlocked()){if(Date.now()>=sessionDeadline)checkIdle();else updateActivity()}},{passive:true,capture:true});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkIdle()});
 window.addEventListener('pagehide',()=>{if(isUnlocked())lockApp('أُغلق التطبيق. يرجى إدخال رمز المرور.');else SecureStore.lock()});
 window.addEventListener('pageshow',()=>{if(isUnlocked())checkIdle();else refreshGate()});
 $('restore-close').onclick=()=>$('restore-dialog').close();
 $('restore-dialog').addEventListener('close',()=>{restoreRaw=null;$('restore-pass').value=''});
 $('restore-form').onsubmit=async e=>{
  e.preventDefault();if(!isUnlocked()||!restoreRaw)return;
  const pass=normPass($('restore-pass').value),raw=restoreRaw,token=SecureStore.token();$('restore-pass').value='';$('restore-submit').disabled=true;$('restore-message').textContent='جاري التحقق…';
  try{
   const data=await SecureStore.readBackup(raw,pass,validate);
   if(!isUnlocked()||SecureStore.token()!==token)return;
   if(!confirm('استبدال الطلبات والإعدادات الحالية بالنسخة المختارة؟ تحقق من أنك حفظت نسخة احتياطية من السجل الحالي.'))return;
   if(await commit(()=>data)){$('restore-dialog').close();selected=db.products[0].id;renderAll();renderSelected(true);toast('تمت استعادة النسخة وتشفيرها بالرمز الحالي.')}
  }catch(err){if(isUnlocked())$('restore-message').textContent=err.message}finally{$('restore-submit').disabled=false}
 };
 $('legacy-recover').onclick=async()=>{
  if(!isUnlocked()||!db.legacyRecovery)return;
  if(!confirm('احفظ نسخة مشفرة من السجل الحالي قبل الاسترجاع. هل تريد استعادة النسخة القديمة؟'))return;
  try{
   const saved=db.legacyRecovery;
   if(saved.database!==null){
    const older=validate(JSON.parse(saved.database));
    if(await commit(()=>older)){selected=db.products[0].id;renderAll();renderSelected(true);toast('تمت استعادة السجل القديم مشفرًا.')}
   }else if(saved.replies!==null){
    const legacy=JSON.parse(saved.replies);
    if(typeof legacy?.payment!=='string'||!legacy.links||typeof legacy.links!=='object'||Array.isArray(legacy.links))throw Error('النسخة القديمة غير صالحة.');
    if(await commit(d=>{d.settings.payment=legacy.payment;d.settings.links={...legacy.links};delete d.legacyRecovery;return d})){toast('تمت استعادة إعدادات الردود مشفرة.')}
   }
  }catch(err){alert(err.message)}
 };
 $('change-pass').onclick=()=>{if(isUnlocked()){$('change-message').textContent='';$('change-form').reset();$('change-dialog').showModal()}};
 $('change-close').onclick=()=>$('change-dialog').close();
 $('change-dialog').addEventListener('close',()=>$('change-form').reset());
 $('change-form').onsubmit=async e=>{
  e.preventDefault();if(!isUnlocked()||commitBusy)return;
  const old=normPass($('old-pass').value),next=normPass($('new-pass').value),confirmNext=normPass($('new-confirm').value);$('change-form').reset();
  if(next!==confirmNext||!SecureStore.validPass(next)){$('change-message').textContent='الرمزان غير متطابقين أو أن الرمز الجديد ضعيف.';return}
  $('change-submit').disabled=true;commitBusy=true;$('change-message').textContent='جاري إعادة التشفير…';
  try{await SecureStore.changePass(old,next,validate);if(isUnlocked())lockApp('تم تغيير رمز المرور. أدخل الرمز الجديد.')}
  catch(err){if(isUnlocked())$('change-message').textContent=err.message}
  finally{$('change-submit').disabled=false;commitBusy=false}
 };
}
