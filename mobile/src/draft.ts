import type {DraftRoute} from "./ledger";
/** `requestId` is the entry's idempotency key. A resumed draft must reuse it, so
 * a save whose response was lost cannot be recorded twice. */
export type EntryDraft={requestId:string;kind:string;digits:string;neg:boolean;source:string;target:string;category:string;date:string;note:string};
export type SavedDraft={route:DraftRoute;entry:EntryDraft};

/** One unsaved entry, in memory only, kept across a session expiry. It belongs to
 * one account: signing in as anyone else, the demo included, discards it. */
export class DraftVault{
  private saved:(SavedDraft&{owner:string})|null=null;
  keep(owner:string,route:DraftRoute,entry:EntryDraft){this.saved={owner,route,entry};}
  peek(owner:string):SavedDraft|null{return this.saved?.owner===owner?{route:this.saved.route,entry:this.saved.entry}:null;}
  /** Call when an account becomes active. */
  claim(owner:string){if(this.saved&&this.saved.owner!==owner)this.saved=null;}
  clear(){this.saved=null;}
  get pending(){return this.saved!==null;}
}
