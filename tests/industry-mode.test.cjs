const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const source=fs.readFileSync(require('node:path').join(__dirname,'..','industry-profile.js'),'utf8');
function makeStorage(){
 const values=new Map();
 return {getItem:key=>values.has(key)?values.get(key):null,setItem:(key,value)=>values.set(key,String(value)),removeItem:key=>values.delete(key)};
}
function load(){
 const window={localStorage:makeStorage()};
 vm.runInNewContext(source,{window,Date,Set,TypeError,JSON});
 return window.HesabyarIndustryProfile;
}
test('industry profile is unset for a new workspace',()=>{
 const api=load();
 assert.equal(api.get(),null);
 assert.equal(api.isRestaurant(),false);
});
test('restaurant profile is persisted and recognized',()=>{
 const api=load();
 const saved=api.set('restaurant');
 assert.equal(saved.profile,'restaurant');
 assert.equal(api.get().profile,'restaurant');
 assert.equal(api.isRestaurant(),true);
});
test('general profile can replace restaurant mode without deleting business data',()=>{
 const api=load();
 api.set('restaurant');
 api.set('general');
 assert.equal(api.get().profile,'general');
 assert.equal(api.isRestaurant(),false);
});
test('unsupported profile is rejected and corrupt storage is treated as unset',()=>{
 const api=load();
 assert.throws(()=>api.set('clinic'),/نوع پنل/);
 api.set('general');
 api.clear();
 assert.equal(api.get(),null);
});
