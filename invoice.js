'use strict';
// Invoice settings and issuance stay in the existing local order database.
const DEFAULT_INVOICE_BRAND={name:'Digital Box',phone:'',logo:'',stamp:''};
const isInvoiceImage=v=>typeof v==='string'&&v.length<=650000&&(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/).test(v);
function invoiceBrand(d=db){
 const b=d.settings.invoice||DEFAULT_INVOICE_BRAND;
 return {name:typeof b.name==='string'&&b.name.trim()?b.name.trim().slice(0,80):'Digital Box',phone:typeof b.phone==='string'?b.phone.trim().slice(0,40):'',logo:isInvoiceImage(b.logo)?b.logo:'',stamp:isInvoiceImage(b.stamp)?b.stamp:''};
}
function validInvoiceBrand(b){
 return b&&typeof b.name==='string'&&b.name.trim()&&b.name.length<=80&&typeof b.phone==='string'&&b.phone.length<=40&&['logo','stamp'].every(k=>b[k]===''||isInvoiceImage(b[k]));
}
function validIssuedInvoice(i,o){
 return i&&typeof i.number==='string'&&i.number===invoiceNumber(o)&&validTime(i.issuedAt)&&Date.parse(i.issuedAt)>=Date.parse(o.paidAt)&&typeof i.sellerName==='string'&&i.sellerName.trim()&&i.sellerName.length<=80&&typeof i.sellerPhone==='string'&&i.sellerPhone.length<=40&&typeof i.customer==='string'&&i.customer.length<=80;
}
function invoiceNumber(o){return 'INV-'+localDate(o.paidAt).slice(0,4)+'-'+o.id.replace(/^DB-/,'')}
let invoiceDraft={...DEFAULT_INVOICE_BRAND},invoiceFile=null,invoiceTicket=0;
function renderInvoiceSettings(){
 invoiceDraft=invoiceBrand();
 $('invoice-seller').value=invoiceDraft.name;$('invoice-phone').value=invoiceDraft.phone;renderBrandImages();
}
function renderBrandImages(){
 $('invoice-logo-preview').src=invoiceDraft.logo||'./icon-192.png';
 $('invoice-stamp-preview').hidden=!invoiceDraft.stamp;
 $('invoice-stamp-empty').hidden=!!invoiceDraft.stamp;
 if(invoiceDraft.stamp)$('invoice-stamp-preview').src=invoiceDraft.stamp;else $('invoice-stamp-preview').removeAttribute('src');
}
function loadInvoiceImage(src){
 return new Promise((resolve,reject)=>{const i=new Image();i.onload=()=>resolve(i);i.onerror=()=>reject(Error('تعذر قراءة الصورة'));i.src=src});
}
async function uploadInvoiceImage(file,key){
 if(!file||!isUnlocked())return;const token=SecureStore.token();
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>10000000)throw Error('اختر صورة PNG أو JPG أو WebP أقل من 10 ميجابايت.');
 const url=URL.createObjectURL(file);
 try{
  const im=await loadInvoiceImage(url),canvas=document.createElement('canvas'),scale=Math.min(1,420/Math.max(im.width,im.height));canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);
  let data=canvas.toDataURL('image/png');if(!isInvoiceImage(data))data=canvas.toDataURL('image/webp',.84);if(!isInvoiceImage(data))throw Error('حجم الصورة بعد المعالجة كبير.');if(isUnlocked()&&SecureStore.token()===token){invoiceDraft[key]=data;renderBrandImages();}
 }finally{URL.revokeObjectURL(url)}
}
async function saveInvoiceBrand(){
 if(!isUnlocked())return false;
 const b={...invoiceDraft,name:$('invoice-seller').value.trim(),phone:$('invoice-phone').value.trim()};
 if(!validInvoiceBrand(b)){alert('تحقق من بيانات هوية الفاتورة.');return false}
 if(await commit(d=>{d.settings.invoice=b})){toast('تم حفظ هوية الفاتورة.');return true}return false
}
async function importFatoraBrand(){
 if(!isUnlocked())return;
 try{
  const raw=localStorage.getItem('fatora-pro-draft-v1'),f=raw?JSON.parse(raw):null;
  if(!f||typeof f!=='object'||!(f.sellerName||f.sellerPhone||isInvoiceImage(f.logo)||isInvoiceImage(f.signature))){alert('لم أجد هوية محفوظة في فاتورة برو داخل هذا المتصفح. يمكنك رفع الشعار والختم هنا.');return}
  if(!confirm('استيراد الاسم ورقم التواصل والشعار والختم المحفوظة في فاتورة برو؟ لن نستورد الطلبات أو الفواتير.'))return;
  invoiceDraft={name:String(f.sellerName||'Digital Box').trim().slice(0,80)||'Digital Box',phone:String(f.sellerPhone||'').trim().slice(0,40),logo:isInvoiceImage(f.logo)?f.logo:'',stamp:isInvoiceImage(f.signature)?f.signature:''};
  $('invoice-seller').value=invoiceDraft.name;$('invoice-phone').value=invoiceDraft.phone;renderBrandImages();await saveInvoiceBrand();
 }catch{alert('تعذر قراءة هوية فاتورة برو. يمكنك إدخالها يدويًا.')}
}
function invoiceData(o,b){
 if(!o?.invoice||!['paid','delivered','refunded'].includes(o.state))throw Error('ليست هناك فاتورة لهذا الطلب');
 return {number:o.invoice.number,orderId:o.id,issuedAt:o.invoice.issuedAt,paidAt:o.paidAt,customer:o.invoice.customer||'عميل المتجر',sellerName:o.invoice.sellerName,sellerPhone:o.invoice.sellerPhone,product:o.title,quantity:o.quantity,unitCents:o.unitCents,totalCents:o.paidCents,refunded:o.state==='refunded',refundAt:o.refundedAt||'',logo:b.logo||'./icon-192.png',stamp:b.stamp};
}
async function showInvoice(id){
 if(!isUnlocked())return;
 let o=order(id);if(!o||(!paid(o)&&!(o.state==='refunded'&&o.invoice)))return;
 if(!o.invoice){
  if(!paid(o))return;
  let customer=o.customer||'';
  if(!customer){const value=prompt('اسم العميل على الفاتورة (اختياري). اتركه فارغًا للفواتير العامة.','');if(value===null)return;customer=value.trim().slice(0,80)}
  const expected=o.state;
  if(!await commit(d=>{const r=d.orders.find(x=>x.id===id);if(!r||!paid(r)||r.state!==expected)throw Error('تغيرت حالة السداد. أعد فتح الطلب.');if(!r.invoice){const b=invoiceBrand(d);r.invoice={number:invoiceNumber(r),issuedAt:new Date().toISOString(),sellerName:b.name,sellerPhone:b.phone,customer}}}))return;
  o=order(id);
 }
 const ticket=++invoiceTicket,data=invoiceData(o,invoiceBrand());invoiceFile=null;
 for(const key of ['invoice-share','invoice-download','invoice-print'])$(key).disabled=true;
 $('invoice-progress').textContent='جاري تجهيز الفاتورة…';
 if(!$('invoice-dialog').open)$('invoice-dialog').showModal();
 const preview=$('invoice-canvas'),ctx=preview.getContext('2d');ctx.clearRect(0,0,preview.width,preview.height);
 try{
  const [logo,stamp]=await Promise.all([loadInvoiceImage(data.logo).catch(()=>null),data.stamp?loadInvoiceImage(data.stamp).catch(()=>null):null]);
  if(ticket!==invoiceTicket||!isUnlocked())return;
  drawInvoice(preview,data,logo,stamp);
  const jpg=await new Promise((resolve,reject)=>preview.toBlob(b=>b?resolve(b):reject(Error('تعذر إنشاء الصورة')),'image/jpeg',.93));
  if(ticket!==invoiceTicket||!isUnlocked())return;
  const pdf=makeInvoicePdf(new Uint8Array(await jpg.arrayBuffer()),preview.width,preview.height);
  if(ticket!==invoiceTicket||!isUnlocked())return;
  invoiceFile=new File([pdf],data.number+'.pdf',{type:'application/pdf'});
  $('invoice-progress').textContent=data.number+' · '+(data.refunded?'مستردة بالكامل':'مدفوعة بالكامل');
  for(const key of ['invoice-share','invoice-download','invoice-print'])$(key).disabled=false;
 }catch(e){if(ticket===invoiceTicket)$('invoice-progress').textContent='تعذر تجهيز الفاتورة: '+e.message}
}
function drawInvoice(canvas,d,logo,stamp){
 const c=canvas.getContext('2d'),W=canvas.width,H=canvas.height;
 const ink='#172f39',teal='#137d71',muted='#687c82',line='#d9e5e2',pale='#e9f6f2';
 c.clearRect(0,0,W,H);c.fillStyle='#ffffff';c.fillRect(0,0,W,H);
 const gradient=c.createLinearGradient(0,0,W,0);gradient.addColorStop(0,teal);gradient.addColorStop(1,'#a8e2d2');c.fillStyle=gradient;c.fillRect(0,0,W,18);
 const font=(n,bold=false)=>{c.font=(bold?'700 ':'400 ')+n+'px Tahoma, Arial, sans-serif';c.textBaseline='middle';};
 const txt=(s,x,y,n=30,color=ink,bold=false,align='right',dir='rtl')=>{font(n,bold);c.fillStyle=color;c.textAlign=align;c.direction=dir;c.fillText(String(s),x,y)};
 const hline=y=>{c.strokeStyle=line;c.lineWidth=2;c.beginPath();c.moveTo(58,y);c.lineTo(W-58,y);c.stroke()};
 const rect=(x,y,w,h,color,r=14)=>{c.fillStyle=color;c.beginPath();if(c.roundRect)c.roundRect(x,y,w,h,r);else c.rect(x,y,w,h);c.fill()};
 const wrap=(text,max,n,bold=false)=>{font(n,bold);let result=[],row='';for(const word of String(text).split(/\s+/)){let candidate=(row?row+' ':'')+word;if(c.measureText(candidate).width<=max){row=candidate;continue}if(row)result.push(row);row='';if(c.measureText(word).width>max){for(const character of word){if(c.measureText(row+character).width>max&&row){result.push(row);row=''}row+=character}}else row=word}if(row)result.push(row);return result.length?result:['']};
 const block=(text,x,y,max,n,bold=false,color=ink,lineHeight=Math.ceil(n*1.4),maxLines=Infinity)=>{let lines=wrap(text,max,n,bold);if(lines.length>maxLines){lines=lines.slice(0,maxLines);let last=lines[maxLines-1];font(n,bold);while(c.measureText(last+'…').width>max&&last.length)last=last.slice(0,-1);lines[maxLines-1]=last+'…'}lines.forEach((v,i)=>txt(v,x,y+i*lineHeight,n,color,bold));return lines.length*lineHeight};
 const image=(im,x,y,w,h)=>{if(!im)return;const scale=Math.min(w/im.width,h/im.height);const dw=im.width*scale,dh=im.height*scale;c.drawImage(im,x+(w-dw)/2,y+(h-dh)/2,dw,dh)};
 const amt=v=>(v/100).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
 image(logo,W-198,62,140,140);
 block(d.sellerName,W-218,102,390,36,true,ink,43,2);
 if(d.sellerPhone)block(d.sellerPhone,W-218,193,390,27,false,muted,32,1);
 txt('فاتورة مبيعات',58,108,53,ink,true,'left');txt(d.number,58,171,29,muted,false,'left','ltr');
 rect(58,215,250,55,d.refunded?'#fbece9':pale);
 txt(d.refunded?'مستردة بالكامل':'مدفوعة بالكامل',183,242,28,d.refunded?'#a34343':teal,true,'center');
 hline(300);
 txt('إلى',W-58,344,26,muted);block(d.customer,W-58,393,550,34,true,ink,44,2);
 txt('رقم الطلب',58,344,26,muted,false,'left');txt(d.orderId,58,393,32,ink,true,'left','ltr');
 txt('تاريخ إصدار الفاتورة',W-58,505,25,muted);txt(new Date(d.issuedAt).toLocaleDateString('ar-SA-u-ca-gregory',{year:'numeric',month:'long',day:'numeric'}),W-58,551,30,ink,true);
 txt('العملة',58,505,25,muted,false,'left');txt('ريال سعودي (ر.س)',58,551,30,ink,true,'left');
 hline(608);
 const left=58,right=W-58,full=right-left;
 rect(left,642,full,82,pale,12);
 // RTL columns: description, quantity, unit price, total. Numbers are LTR.
 txt('الصنف / الخدمة',right-22,683,28,teal,true);txt('الكمية',560,683,28,teal,true,'center');txt('سعر الوحدة',365,683,28,teal,true,'center');txt('الإجمالي',155,683,28,teal,true,'center');
 const titleHeight=block(d.product,right-22,768,440,30,true,ink,42,5);
 txt(d.quantity,560,768,29,ink,true,'center','ltr');txt(amt(d.unitCents),365,768,28,ink,false,'center','ltr');txt(amt(d.totalCents),155,768,28,ink,true,'center','ltr');
 const itemEnd=Math.max(855,768+titleHeight+20);hline(itemEnd);
 const noteY=itemEnd+38;rect(left,noteY,full,116,'#f6faf8',15);txt('ملاحظة',right-22,noteY+33,25,teal,true);
 txt(d.refunded?'تم تسجيل استرداد كامل المبلغ.':'شكرًا لثقتكم بمتجرنا، يسعدنا خدمتكم دائمًا.',right-22,noteY+81,27,muted);
 const sumY=noteY+170;
 txt('المجموع الفرعي',right,sumY,30,muted);txt(amt(d.totalCents)+' ر.س',left,sumY,31,ink,true,'left');
 txt('الخصم الإضافي',right,sumY+60,29,muted);txt('0.00 ر.س',left,sumY+60,29,ink,false,'left');
 txt('ضريبة مضافة',right,sumY+120,29,muted);txt('غير مضافة',left,sumY+120,29,ink,false,'left');
 rect(left,sumY+170,full,100,ink,13);txt('الإجمالي النهائي',right-22,sumY+220,34,'#ffffff',true);txt(amt(d.totalCents)+' ر.س',left+22,sumY+220,37,'#a9eddd',true,'left');
 let tail=sumY+310;
 if(d.refunded){txt('المبلغ المسترد: '+amt(d.totalCents)+' ر.س',right,tail,26,'#a34343',true);tail+=47}
 else {txt('المبلغ المستلم: '+amt(d.totalCents)+' ر.س',right,tail,26,teal,true);tail+=47}
 if(stamp&&tail<H-105){txt('التوقيع / الختم',right,tail,24,muted);image(stamp,right-295,tail+20,295,Math.min(105,H-tail-53))}
 hline(H-63);txt('Digital Box',58,H-30,20,muted,true,'left','ltr');txt('فاتورة مبيعات  |  '+d.number,right,H-30,20,muted);
}
// One-page A4 PDF. Embeds the browser-rendered Arabic invoice as a high-resolution JPEG.
// All byte offsets are calculated from actual Uint8Array lengths; no external services.
function makeInvoicePdf(jpeg,width,height){
 if(!(jpeg instanceof Uint8Array)||!jpeg.length||width<=0||height<=0)throw Error('صورة فاتورة غير صالحة');
 const enc=new TextEncoder(),parts=[],offsets=[0];let pos=0;
 const push=x=>{const bytes=typeof x==='string'?enc.encode(x):x;parts.push(bytes);pos+=bytes.length};
 const obj=(n,items)=>{offsets[n]=pos;push(n+' 0 obj\n');for(const item of items)push(item);push('\nendobj\n')};
 push('%PDF-1.4\n');
 obj(1,['<< /Type /Catalog /Pages 2 0 R >>']);
 obj(2,['<< /Type /Pages /Kids [3 0 R] /Count 1 >>']);
 obj(3,['<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>']);
 obj(4,['<< /Type /XObject /Subtype /Image /Width '+width+' /Height '+height+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.length+' >>\nstream\n',jpeg,'\nendstream']);
 const stream='q\n595.28 0 0 841.89 0 0 cm\n/Im0 Do\nQ\n';
 obj(5,['<< /Length '+enc.encode(stream).length+' >>\nstream\n'+stream+'endstream']);
 const xref=pos;push('xref\n0 6\n0000000000 65535 f \n');for(let i=1;i<=5;i++)push(String(offsets[i]).padStart(10,'0')+' 00000 n \n');
 push('trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
function invoiceDownload(){
 if(!invoiceFile||!isUnlocked())return;const url=URL.createObjectURL(invoiceFile),a=document.createElement('a');a.href=url;a.download=invoiceFile.name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),12000);
}
function initInvoice(){
 $('invoice-settings').onsubmit=e=>{e.preventDefault();saveInvoiceBrand()};
 $('invoice-import').onclick=importFatoraBrand;
 for(const key of ['logo','stamp']){
  $('invoice-'+key).onchange=async e=>{try{await uploadInvoiceImage(e.target.files[0],key)}catch(err){alert(err.message)}finally{e.target.value=''}};
  $('invoice-'+key+'-clear').onclick=()=>{invoiceDraft[key]='';renderBrandImages()};
 }
 $('invoice-close').onclick=()=>$('invoice-dialog').close();
 $('invoice-dialog').addEventListener('close',()=>{++invoiceTicket;invoiceFile=null});
 $('invoice-download').onclick=invoiceDownload;
 $('invoice-share').onclick=async()=>{
  if(!invoiceFile||!isUnlocked())return;
  try{if(navigator.share&&navigator.canShare?.({files:[invoiceFile]})){await navigator.share({files:[invoiceFile]});return}}catch(e){if(e.name==='AbortError')return}
  if(!isUnlocked())return;invoiceDownload();alert('نزّلنا الفاتورة. أرفق ملف PDF في واتساب يدويًا.');
 };
 $('invoice-print').onclick=()=>{if(invoiceFile&&isUnlocked())window.print()};
}

