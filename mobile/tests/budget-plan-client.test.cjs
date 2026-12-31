const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const source=fs.readFileSync(path.resolve(__dirname,"../src/budgetPlanClient.ts"),"utf8");
const mod={exports:{}};new Function("module","exports",ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports);
const {listBudgetPeriods,saveBudgetPeriod,removeBudgetPeriod}=mod.exports;
function client(){const calls=[];const api={};for(const method of ["get","post","patch","del"])api[method]=async(...args)=>{calls.push([method,...args]);return method==="get"?[{id:args[0]}]:{ok:true};};return {api,calls};}
const draft={month:"2027-02",name:"Ăn uống",icon:"food",limit:3000000,categoryIds:["food"]};
const monthly={id:"stable",planId:"stable",kind:"MONTHLY",month:"2027-02",categoryIds:["food"]};
test("persistent plans are read in the selected period",async()=>{
 const {api,calls}=client();await listBudgetPeriods(api,"2027-02");
 assert.deepEqual(calls,[["get","/budget-plans?month=2027-02"]]);
});
test("create a monthly plan and edit it for one month or from a month onward",async()=>{
 const {api,calls}=client();
 await saveBudgetPeriod(api,draft);
 await saveBudgetPeriod(api,{...draft,categoryIds:["other"]},monthly,"MONTH");
 // The normal editor saves directly from the selected month onward.
 await saveBudgetPeriod(api,draft,monthly);
 assert.deepEqual(calls,[
 ["post","/budget-plans",draft],
 ["patch","/budget-plans/stable/periods/2027-02",{name:"Ăn uống",icon:"food",limit:3000000,categoryIds:["other"],apply:"MONTH"}],
 ["patch","/budget-plans/stable/periods/2027-02",{name:"Ăn uống",icon:"food",limit:3000000,apply:"FUTURE"}]]);
});
test("skip selected month or end recurring budget without deleting past records",async()=>{
 const {api,calls}=client();await removeBudgetPeriod(api,monthly,"MONTH");await removeBudgetPeriod(api,monthly,"FUTURE");
 assert.deepEqual(calls,[["del","/budget-plans/stable/periods/2027-02?apply=MONTH"],["del","/budget-plans/stable/periods/2027-02?apply=FUTURE"]]);
});
