import type {BackOptions} from "./back";
export type {BackOptions};
type Entry={run:()=>boolean|null|undefined;options:BackOptions};
const entries:Entry[]=[],mark="nummivioBack";
let installed=false;

/** The newest handler that accepts wins, and an open modal is always asked first. */
function goBack(escape:boolean){
  const newest=entries.filter(e=>!escape||!e.options.browserOnly).reverse();
  for(const e of [...newest.filter(e=>e.options.modal),...newest.filter(e=>!e.options.modal)])if(e.run())return true;
  return false;
}
/** One extra history entry lets the browser's Back close a sheet instead of leaving the page. */
function arm(){if(!window.history.state?.[mark])window.history.pushState({...window.history.state,[mark]:true},"");}
function install(){
  if(installed||typeof window==="undefined")return;installed=true;
  // Browsers skip history entries added before the user touches the page.
  window.addEventListener("pointerdown",arm,true);
  // TextInput stops keydown before it bubbles. Let a focused modal input use the same close guard.
  window.addEventListener("keydown",e=>{
    if(e.key!=="Escape"||e.defaultPrevented||e.isComposing||!entries.some(entry=>entry.options.modal))return;
    const target=e.target as HTMLElement|null;
    if((target?.tagName==="INPUT"||target?.tagName==="TEXTAREA")&&goBack(true))e.preventDefault();
  },true);
  window.addEventListener("keydown",e=>{
    if(e.key!=="Escape"){arm();return;}
    if(!e.defaultPrevented&&!e.isComposing&&goBack(true))e.preventDefault();
  });
  window.addEventListener("popstate",e=>{
    if(e.state?.[mark])return;
    if(goBack(false))arm();else window.history.back();
  });
}
export const BackHandler={
  addEventListener(_event:"hardwareBackPress",run:Entry["run"],options:BackOptions={}){
    install();
    const entry={run,options};entries.push(entry);
    return {remove(){const i=entries.indexOf(entry);if(i>=0)entries.splice(i,1);}};
  },
};
