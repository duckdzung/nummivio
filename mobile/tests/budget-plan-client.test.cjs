const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const source=fs.readFileSync(path.resolve(__dirname,"../src/budgetPlanClient.ts"),"utf8");
const mod={exports:{}};new Function("module","exports",ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports);
const {budgetKind,listBudgetPeriods,saveBudgetPeriod,removeBudgetPeriod}=mod.exports;
function client(){const calls=[];const api={};for(const method of ["get","post","patch","del"])api[method]=async(...args)=>{calls.push([method,...args]);return method==="get"?[{id:args[0]}]:{ok:true};};return {api,calls};}
const draft={month:"2027-02",name:"Ăn uống",icon:"food",limit:3000000,categoryIds:["food"]};
const monthBudget={id:"old",month:"2027-02",categoryIds:["food"]};
const monthly={...monthBudget,id:"stable",planId:"stable",kind:"MONTHLY"};
test("one-month and persistent plans are both read in the selected period",async()=>{
 const {api,calls}=client();assert.equal((await listBudgetPeriods(api,"2027-02")).length,2);
 assert.deepEqual(calls,[["get","/budgets?month=2027-02"],["get","/budget-plans?month=2027-02"]]);
});
test("create, promote, and edit legacy or persistent definitions independently",async()=>{
 const {api,calls}=client();
 await saveBudgetPeriod(api,draft,"MONTHLY");
 await saveBudgetPeriod(api,draft,"ONCE");
 await saveBudgetPeriod(api,draft,"ONCE",monthBudget);
 await saveBudgetPeriod(api,{...draft,categoryIds:["other"]},"MONTHLY",monthBudget);
 await saveBudgetPeriod(api,draft,"MONTHLY",monthly,"MONTH");
 // The normal editor saves directly from the selected month onward.
 await saveBudgetPeriod(api,draft,"MONTHLY",monthly);
 assert.equal(budgetKind(monthly),"MONTHLY");assert.equal(budgetKind(monthBudget),"ONCE");
 assert.deepEqual(calls,[
 ["post","/budget-plans",draft],
 ["post","/budgets",draft],
 ["patch","/budgets/old",{name:"Ăn uống",icon:"food",limit:3000000}],
 ["post","/budget-plans/from-budget/old",{name:"Ăn uống",icon:"food",limit:3000000,categoryIds:["other"]}],
 ["patch","/budget-plans/stable/periods/2027-02",{name:"Ăn uống",icon:"food",limit:3000000,apply:"MONTH"}],
 ["patch","/budget-plans/stable/periods/2027-02",{name:"Ăn uống",icon:"food",limit:3000000,apply:"FUTURE"}]]);
});
test("skip selected month or end recurring budget without deleting past records",async()=>{
 const {api,calls}=client();await removeBudgetPeriod(api,monthBudget);await removeBudgetPeriod(api,monthly,"MONTH");await removeBudgetPeriod(api,monthly,"FUTURE");
 assert.deepEqual(calls,[["del","/budgets/old"],["del","/budget-plans/stable/periods/2027-02?apply=MONTH"],["del","/budget-plans/stable/periods/2027-02?apply=FUTURE"]]);
});
