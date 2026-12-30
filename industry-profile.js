/* Hesabyar industry profile: a saved workspace mode, independent of shared accounting data. */
(function(root){
 'use strict';
 const KEY='hesabyar_industry_profile_v1';
 const PROFILES=['general','restaurant','retail','manufacturing','services','clinic','education','apparel','watch','mobile','supermarket','autoparts'];
 const ALLOWED=new Set(PROFILES);
 function normalize(value){
  if(!value||typeof value!=='object'||value.version!==1||!ALLOWED.has(value.profile))return null;
  return {version:1,profile:value.profile,updatedAt:typeof value.updatedAt==='string'?value.updatedAt:''};
 }
 function get(){
  try{const raw=root.localStorage.getItem(KEY);if(!raw)return null;return normalize(JSON.parse(raw))}
  catch{return null}
 }
 function set(profile){
  if(!ALLOWED.has(profile))throw new TypeError('نوع پنل انتخاب‌شده معتبر نیست.');
  const value={version:1,profile,updatedAt:new Date().toISOString()};
  root.localStorage.setItem(KEY,JSON.stringify(value));
  return value;
 }
 function clear(){root.localStorage.removeItem(KEY)}
 const api=Object.freeze({key:KEY,profiles:Object.freeze(PROFILES),get,set,clear,isRestaurant:()=>get()?.profile==='restaurant'});
 root.HesabyarIndustryProfile=api;
})(typeof window!=='undefined'?window:globalThis);
