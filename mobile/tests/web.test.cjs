const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
function load(name,scope={},deps={}){
 const source=fs.readFileSync(path.resolve(__dirname,"../src/"+name+".ts"),"utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
 const mod={exports:{}},names=Object.keys(scope);
 new Function("module","exports","require",...names,outputText)(mod,mod.exports,k=>deps[k],...names.map(k=>scope[k]));return mod.exports;
}
/** A tab opened from another page, so leaving the app is visible as index 0. */
function browser(){
 const listeners={},entries=[null,null];let index=1;
 const fire=(type,event={})=>{for(const run of listeners[type]||[])run({defaultPrevented:false,preventDefault(){this.defaultPrevented=true},...event});};
 const history={get state(){return entries[index]},pushState(s){entries.splice(index+1);entries.push(s);index++;},back(){if(index>0){index--;fire("popstate",{state:entries[index]});}}};
 return {window:{history,addEventListener:(type,run)=>(listeners[type]??=[]).push(run)},fire,history,left:()=>index===0};
}
const event="hardwareBackPress";
test("browser Back closes the newest layer, then leaves the page",()=>{
 const b=browser(),{BackHandler}=load("back.web",{window:b.window}),calls=[];
 const page=BackHandler.addEventListener(event,()=>{calls.push("page");page.remove();return true;});
 b.fire("pointerdown");b.fire("pointerdown");
 const modal=BackHandler.addEventListener(event,()=>{calls.push("modal");modal.remove();return true;},{modal:true});
 BackHandler.addEventListener(event,()=>{calls.push("late");return false;});
 b.history.back();assert.deepEqual(calls,["modal"]);assert.equal(b.left(),false);
 b.history.back();assert.deepEqual(calls,["modal","late","page"]);assert.equal(b.left(),false);
 b.history.back();assert.equal(b.left(),true);
});
test("Escape skips browser-only handlers and text composition",()=>{
 const b=browser(),{BackHandler}=load("back.web",{window:b.window});let tab=0,sheet=0;
 BackHandler.addEventListener(event,()=>{tab++;return true;},{browserOnly:true});
 b.fire("keydown",{key:"Escape"});assert.equal(tab,0);
 BackHandler.addEventListener(event,()=>{sheet++;return true;});
 b.fire("keydown",{key:"Escape",isComposing:true});assert.equal(sheet,0);
 b.fire("keydown",{key:"Escape"});assert.equal(sheet,1);assert.equal(tab,0);
});
test("Escape from a focused category input still reaches only the top sheet",()=>{
 const listeners=[];
 const window={addEventListener:(type,run,capture)=>{if(type==="keydown"&&capture===true)listeners.push(run)}};
 const {BackHandler}=load("back.web",{window});
 const calls=[];
 for(const name of ["picker","editor"])BackHandler.addEventListener(event,()=>{calls.push(name);return true},{modal:true});
 // React Native Web stops keydown at the input. Only capture listeners run.
 const eventForInput={target:{tagName:"INPUT"},key:"Escape",preventDefault(){this.defaultPrevented=true}};
 for(const listen of listeners)listen({...eventForInput,isComposing:true});
 assert.deepEqual(calls,[]);
 for(const listen of listeners)listen(eventForInput);
 assert.deepEqual(calls,["editor"]);
 assert.equal(eventForInput.defaultPrevented,true);
});
test("a web session is kept in the tab and removed on logout",async()=>{
 const data=new Map(),sessionStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k)};
 const store=load("sessionStore.web",{window:{sessionStorage}});
 assert.equal(await store.getItemAsync("s"),null);
 await store.setItemAsync("s","x");assert.equal(await store.getItemAsync("s"),"x");
 await store.deleteItemAsync("s");assert.equal(data.size,0);
});
test("only a development browser falls back to its own origin",()=>{
 const old=process.env.EXPO_PUBLIC_RELEASE_CHANNEL,page={document:{},window:{location:{origin:"http://192.168.1.5:8081"}}};
 try{
  delete process.env.EXPO_PUBLIC_RELEASE_CHANNEL;
  assert.equal(load("releaseConfig",page).devWebOrigin(),"http://192.168.1.5:8081");
  assert.equal(load("releaseConfig",{document:undefined}).devWebOrigin(),undefined);
  process.env.EXPO_PUBLIC_RELEASE_CHANNEL="production";
  assert.equal(load("releaseConfig",page).devWebOrigin(),undefined);
 }finally{old===undefined?delete process.env.EXPO_PUBLIC_RELEASE_CHANNEL:process.env.EXPO_PUBLIC_RELEASE_CHANNEL=old;}
});
test("request keys stay valid UUIDs without a secure context",()=>{
 const {randomUUID}=load("uuid.web",{crypto:{getRandomValues:b=>require("node:crypto").webcrypto.getRandomValues(b)}});
 const ids=new Set(Array.from({length:50},()=>randomUUID()));assert.equal(ids.size,50);
 for(const id of ids)assert.match(id,/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
});
test("keyboard keys map to the money pad",()=>{
 const {padKey}=load("webKeys",{},{react:{},"react-native":{}});
 assert.deepEqual(["7","Backspace","Delete","-","*","/","a","F1"].map(padKey),["7","del","C","−","×","÷",undefined,undefined]);
});
test("each web module has the same extension as the native one it replaces",()=>{
 // Metro tries every form of one extension before the next, so x.ts hides x.web.tsx.
 const src=path.resolve(__dirname,"../src"),web=fs.readdirSync(src).filter(f=>f.includes(".web."));assert(web.length>0);
 for(const f of web)assert(fs.existsSync(path.join(src,f.replace(".web.","."))),f);
});
