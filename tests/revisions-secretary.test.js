// The latest revision removed account creation from both barangay roles.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
for(const role of ['captain','secretary']){
 const nodes=new Map(),pages={},calls=[];const $=id=>{if(!nodes.has(id))nodes.set(id,{tagName:'SPAN',value:'',textContent:''});return nodes.get(id)};
 const SB={api:async(...args)=>{calls.push(args);throw Error('Account page must not call account creation endpoint')},$,page:(k,f)=>{pages[k]=f}};
 vm.runInNewContext(fs.readFileSync(`assets/js/pages/${role}.js`,'utf8'),{window:{SB},document:{},setTimeout,clearTimeout});
 (async()=>{await pages[`${role}:account`]({name:'Barangay Staff',barangay:'Poblacion',username:'test_user',role,status:'active'});const prefix=role==='captain'?'cap':'sec';assert.equal($(`${prefix}-acc-display-name`).textContent,'Barangay Staff');assert.equal($(`${prefix}-acc-username`).textContent,'test_user');assert.equal(calls.length,0);assert.doesNotMatch(fs.readFileSync(`${role}/account.html`,'utf8'),/Create Account/i);console.log(`PASS ${role} account data retained and no creation control`)})().catch(e=>{console.error(e);process.exitCode=1});
}
