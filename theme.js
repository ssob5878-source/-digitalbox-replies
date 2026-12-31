'use strict';
(() => {
 const key='digitalbox_appearance_v2', accentKey='digitalbox_accent_v1';
 const colors={royal:'#091328',night:'#10182c',morning:'#f6f3ed',crystal:'#eaf2f6'};
 const accents=['auto','navy','violet','amethyst','gold','burgundy','emerald'];
 const root=document.documentElement,control=document.getElementById('theme-choice'),meta=document.querySelector('meta[name="theme-color"]');
 const buttons=[...document.querySelectorAll('[data-accent-choice]')];
 function read(key){try{return localStorage.getItem(key)}catch{return null}}
 function write(key,value){try{localStorage.setItem(key,value)}catch{}}
 function apply(value,save){
   const theme=Object.hasOwn(colors,value)?value:'royal';
   root.dataset.theme=theme;control.value=theme;
   if(meta)meta.setAttribute('content',colors[theme]);
   if(save)write(key,theme);
 }
 function applyAccent(value,save){
   const accent=accents.includes(value)?value:'auto';
   root.dataset.accent=accent;
   for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.accentChoice===accent));
   if(save)write(accentKey,accent);
 }
 apply(read(key)||'royal',false);applyAccent(read(accentKey),false);
 control.addEventListener('change',()=>apply(control.value,true));
 for(const button of buttons)button.addEventListener('click',()=>applyAccent(button.dataset.accentChoice,true));
 window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue,false);if(e.key===accentKey)applyAccent(e.newValue,false)});
 const card=document.querySelector('.vault-card');
 if(card&&matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)').matches){
   card.addEventListener('pointermove',e=>{const r=card.getBoundingClientRect();card.style.setProperty('--shine-x',((e.clientX-r.left)/r.width*100).toFixed(1)+'%');card.style.setProperty('--shine-y',((e.clientY-r.top)/r.height*100).toFixed(1)+'%')},{passive:true});
   card.addEventListener('pointerleave',()=>{card.style.removeProperty('--shine-x');card.style.removeProperty('--shine-y')});
 }
})();
