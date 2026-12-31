const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
function load(name,deps={},network=fetch){
 const source=fs.readFileSync(path.resolve(__dirname,"../src/"+name+".ts"),"utf8");
 const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}});
 const mod={exports:{}};new Function("module","exports","require","fetch",outputText)(mod,mod.exports,k=>deps[k],network);return mod.exports;
}
test("release URL rejects missing HTTPS, placeholders, credentials and unexpected paths",()=>{
 const {normalizeApiBase}=load("releaseConfig");
 for(const v of [undefined,"","http://api.nummivio.dev","https://localhost","https://api.example.org","https://api.example.invalid","https://api.nummivio.test","https://user:pw@api.nummivio.dev","https://api.nummivio.dev?q=x","https://api.nummivio.dev/other"])assert.equal(normalizeApiBase(v,true),null,String(v));
 assert.equal(normalizeApiBase("https://api.nummivio.dev/",true),"https://api.nummivio.dev/api/v1");
 assert.equal(normalizeApiBase("https://api.nummivio.dev/api/v1/",true),"https://api.nummivio.dev/api/v1");
 assert.equal(normalizeApiBase(undefined,false),"http://localhost:8080/api/v1");
});
test("production ignores legacy/other-origin sessions and never makes an insecure request",async()=>{
 const keys=["EXPO_PUBLIC_API_URL","EXPO_PUBLIC_RELEASE_CHANNEL","EXPO_PUBLIC_REGISTRATION_MODE"],old=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 try{
  process.env.EXPO_PUBLIC_RELEASE_CHANNEL="production";process.env.EXPO_PUBLIC_API_URL="http://localhost:8080";
  let sent=0,cleared=0;const native={getItemAsync:async()=>JSON.stringify({accessToken:"old",refreshToken:"old",user:{id:"1",email:"test@example.invalid"}}),deleteItemAsync:async()=>{cleared++},setItemAsync:async()=>{}};
   const {ApiClient}=load("api",{"./sessionStore":native,"./releaseConfig":load("releaseConfig")},async()=>{sent++});
  const api=new ApiClient();await api.boot();assert.equal(api.session,null);assert.equal(cleared,1);
  await assert.rejects(api.auth("login",{}),/HTTPS/);assert.equal(sent,0);
 }finally{for(const k of keys)old[k]===undefined?delete process.env[k]:process.env[k]=old[k];}
});
test("update manifest rejects malformed, excessive and non-integral release metadata",()=>{
 const {validUpdate}=load("updateManifest");
 const valid={available:true,versionName:"0.1.16",versionCode:100003,size:22000000,sha256:"a".repeat(64)};
 assert.equal(validUpdate(valid),true);
 for(const value of [null,{}, {available:false}, {...valid,versionCode:1.5},{...valid,versionCode:0},{...valid,versionCode:2100000001},{...valid,size:100000001},{...valid,size:0},{...valid,sha256:"not-a-sha"},{...valid,versionName:"../../bad"}])assert.equal(validUpdate(value),false);
});

test("update checking distinguishes current, new, unpublished and malformed manifests",()=>{
 const {classifyUpdate,checkSettleDelay}=load("updateManifest");
 const valid={available:true,versionName:"0.1.20",versionCode:100018,size:23000000,sha256:"a".repeat(64)};
 assert.equal(classifyUpdate(valid,100017).kind,"available");
 assert.equal(classifyUpdate(valid,100018).kind,"current");
 assert.equal(classifyUpdate(valid,100019).kind,"current");
 assert.equal(classifyUpdate({available:false},100017).kind,"empty");
 assert.equal(classifyUpdate(null,100017).kind,"error");
 assert.equal(classifyUpdate({...valid,sha256:"bad"},100017).kind,"error");
 assert.equal(classifyUpdate(valid,NaN).kind,"error");
 assert.equal(checkSettleDelay(0),300);assert.equal(checkSettleDelay(100),200);assert.equal(checkSettleDelay(300),0);assert.equal(checkSettleDelay(2000),0);
});
