'use strict';
// The only persistent application database in V6 is this authenticated encrypted envelope.
const SecureStore=(()=>{
 const STORAGE='digitalbox_encrypted_vault_v1',FORMAT='digitalbox-vault',VERSION=1,ITERATIONS=600000,MAX=20*1024*1024;
 const enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});let sessionKey=null,generation=0,queue=Promise.resolve();
 function cryptoReady(){return !!globalThis.crypto?.subtle&&typeof crypto.getRandomValues==='function'}
 function requireCrypto(){if(!cryptoReady())throw Error('التشفير غير متاح في هذا المتصفح. افتح التطبيق عبر HTTPS ومتصفح حديث.')}
 function b64(bytes){let str='';for(let i=0;i<bytes.length;i+=16384)str+=String.fromCharCode(...bytes.subarray(i,i+16384));return btoa(str)}
 function bytes(s){if(typeof s!=='string'||s.length>MAX||!s.length||s.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(s))throw Error('تنسيق مشفّر غير صالح.');const str=atob(s),out=new Uint8Array(str.length);for(let i=0;i<str.length;i++)out[i]=str.charCodeAt(i);return out}
 function random(n){return crypto.getRandomValues(new Uint8Array(n))}
 function parse(raw){
  if(typeof raw!=='string'||raw.length>MAX)throw Error('النسخة المشفرة غير صالحة أو كبيرة جدًا.');
  const e=JSON.parse(raw);
  if(!e||e.format!==FORMAT||e.version!==VERSION||e.algorithm!=='AES-256-GCM'||e.kdf!=='PBKDF2-SHA256'||e.iterations!==ITERATIONS||!Number.isSafeInteger(e.revision)||e.revision<1||bytes(e.salt).length!==16||bytes(e.iv).length!==12||bytes(e.ciphertext).length<16)throw Error('تنسيق نسخة Digital Box المشفرة غير صالح.');
  return e;
 }
 function aad(e){return enc.encode([e.format,e.version,e.algorithm,e.kdf,e.iterations,e.salt,e.revision].join('|'))}
 function validPass(s){
  if(typeof s!=='string'||s.length>128)return false;
  if(/^[0-9]+$/.test(s))return s.length>=8&&!/^([0-9])\1+$/.test(s)&&!('01234567890123456789'.includes(s)||'98765432109876543210'.includes(s));
  return s.length>=12&&s.trim().length>=12;
 }
 async function derive(pass,salt){
  requireCrypto();const material=await crypto.subtle.importKey('raw',enc.encode(pass),{name:'PBKDF2'},false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:ITERATIONS,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
 }
 async function seal(data,key,salt,revision){
  const e={format:FORMAT,version:VERSION,algorithm:'AES-256-GCM',kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt,revision,iv:b64(random(12))};
  const plaintext=enc.encode(JSON.stringify(data));
  try{const out=await crypto.subtle.encrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:aad(e),tagLength:128},key,plaintext);e.ciphertext=b64(new Uint8Array(out));return JSON.stringify(e)}finally{plaintext.fill(0)}
 }
 async function open(raw,key){
  const e=parse(raw);let plaintext;
  try{plaintext=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(e.iv),additionalData:aad(e),tagLength:128},key,bytes(e.ciphertext)));return JSON.parse(dec.decode(plaintext))}finally{if(plaintext)plaintext.fill(0)}
 }
 const raw=()=>localStorage.getItem(STORAGE);
 const exists=()=>raw()!==null;
 const active=()=>sessionKey!==null;
 const token=()=>generation;
 function lock(){generation++;sessionKey=null}
 function check(g){if(g!==generation||!sessionKey)throw Error('التطبيق مقفل. افتحه مرة أخرى.')}
 function serial(fn){
  const task=queue.then(()=>navigator.locks?.request?navigator.locks.request(STORAGE,{mode:'exclusive'},fn):fn());
  queue=task.catch(()=>{});return task
 }
 function put(expected,next){
  if(raw()!==expected)throw Error('تغير السجل في نافذة أخرى. أعد المحاولة.');
  localStorage.setItem(STORAGE,next);
  if(raw()!==next)throw Error('تعذر التحقق من حفظ السجل المشفر.');
 }
 async function create(pass,loadLegacy,validate,cleanup){
  if(!validPass(pass))throw Error('اختر 8 أرقام عشوائية على الأقل أو عبارة مرور لا تقل عن 12 حرفًا.');
  const g=generation;
  return serial(async()=>{
   if(exists())throw Error('يوجد سجل مشفر بالفعل. افتحه برمز المرور.');
   const data=validate(loadLegacy()),salt=b64(random(16)),key=await derive(pass,salt),next=await seal(data,key,salt,1);
   // Verify the authenticated ciphertext before changing storage; verify again after writing.
   if(JSON.stringify(validate(await open(next,key)))!==JSON.stringify(data))throw Error('فشل التحقق من التشفير.');
   if(g!==generation)throw Error('أُلغي فتح التطبيق.');
   put(null,next);
   try{if(JSON.stringify(validate(await open(raw(),key)))!==JSON.stringify(data))throw Error('فشل التحقق بعد الحفظ.')}
   catch(e){if(raw()===next)localStorage.removeItem(STORAGE);throw e}
   // The original data is removed only after the ciphertext has been saved and verified.
   cleanup();
   if(g!==generation)throw Error('التطبيق مقفل؛ افتحه برمز المرور الجديد.');
   sessionKey=key;return data;
  })
 }
 async function unlock(pass,validate){
  const g=generation;return serial(async()=>{
   const saved=raw(),e=parse(saved),key=await derive(pass,e.salt);let data;
   try{data=validate(await open(saved,key))}catch{throw Error('رمز المرور غير صحيح أو الملف المشفر تالف.')}
   if(g!==generation||raw()!==saved)throw Error('تغير السجل أثناء فتحه. حاول مرة أخرى.');
   sessionKey=key;return data
  })
 }
 async function mutate(fn,validate){
  const g=generation;check(g);
  return serial(async()=>{
   check(g);const saved=raw(),header=parse(saved),key=sessionKey;
   const current=validate(await open(saved,key));check(g);
   if(header.revision>=Number.MAX_SAFE_INTEGER-1)throw Error('بلغ السجل الحد الأقصى للمراجعات.');
   const next=validate(fn(current)||current),cipher=await seal(next,key,header.salt,header.revision+1);
   check(g);put(saved,cipher);return next
  })
 }
 async function readBackup(rawFile,pass,validate){
  const e=parse(rawFile),k=await derive(pass,e.salt);
  try{return validate(await open(rawFile,k))}catch{throw Error('رمز النسخة غير صحيح أو الملف تالف.')}
 }
 function encryptedBackup(){const saved=raw();parse(saved);return saved}
 async function changePass(oldPass,newPass,validate){
  if(!validPass(newPass))throw Error('اختر 8 أرقام عشوائية على الأقل أو عبارة مرور لا تقل عن 12 حرفًا.');
  const g=generation;check(g);
  return serial(async()=>{
   check(g);const old=raw(),header=parse(old);let data;
   try{data=validate(await open(old,await derive(oldPass,header.salt)))}catch{throw Error('رمز المرور الحالي غير صحيح.')}
   const salt=b64(random(16)),newKey=await derive(newPass,salt),cipher=await seal(data,newKey,salt,header.revision+1);
   if(JSON.stringify(validate(await open(cipher,newKey)))!==JSON.stringify(data))throw Error('فشل التحقق من الرمز الجديد.');
   check(g);put(old,cipher);sessionKey=newKey;generation++;return data;
  })
 }
 return {STORAGE,cryptoReady,validPass,exists,active,token,lock,create,unlock,mutate,readBackup,encryptedBackup,changePass,isEncrypted(s){try{parse(s);return true}catch{return false}}};
})();
