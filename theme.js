'use strict';
(() => {
 const key='digitalbox_appearance_v1',colors={night:'#101722',morning:'#f4f6f8',crystal:'#eaf2f6'};
 const root=document.documentElement,control=document.getElementById('theme-choice'),meta=document.querySelector('meta[name="theme-color"]');
 function apply(value,save){
   const theme=Object.hasOwn(colors,value)?value:'night';
   root.dataset.theme=theme;control.value=theme;
   if(meta)meta.setAttribute('content',colors[theme]);
   if(save)try{localStorage.setItem(key,theme)}catch{}
 }
 let initial=root.dataset.theme;try{initial=localStorage.getItem(key)||initial}catch{}apply(initial,false);
 control.addEventListener('change',()=>apply(control.value,true));
 window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue,false)});
})();

