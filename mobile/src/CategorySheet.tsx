import {font} from "./theme";
import React,{useState,useMemo} from "react";
import {ScrollView,View,Keyboard} from "react-native";
import type {ApiClient} from "./api";
import {categoryIcon} from "./brand";
import {CategoryEditor} from "./CategoryEditor";
import {BottomSheet,Words,ActionRow,Rule,SearchBox} from "./LedgerUI";
import {makeIndex,normalizeSearch,type Books,type Category} from "./ledger";

/** The parent row expands inline. Only an active final node can be posted to. */
export function CategorySheet({api,books,kind,chosen,onSelect,onClose,onCreated,initialCreateParent}:{api:ApiClient;books:Books;kind:string;chosen:string;onSelect:(id:string)=>void;onClose:()=>void;onCreated:(c:Category)=>void;initialCreateParent?:string}){
  const index=useMemo(()=>makeIndex(books),[books]);
  const [open,O]=useState<string|null>(index.cats.get(chosen)?.parentId||(index.parents.has(chosen)?chosen:null)),[search,S]=useState("");
  const [create,C]=useState(!!initialCreateParent),[name,N]=useState("");
  const available=books.categories.filter(c=>c.type===kind&&!c.archived&&(!c.parentId||!index.cats.get(c.parentId)?.archived));
  const roots=available.filter(c=>!c.parentId);
  const order=(a:Category,b:Category)=>a.name.localeCompare(b.name,"vi");
  const q=normalizeSearch(search);
  const results=available.filter(c=>index.leaf(c)&&normalizeSearch(index.path(c.id)).includes(q)).sort(order);
  const choose=(id:string)=>{Keyboard.dismiss();onSelect(id);onClose();};
  if(create)return <CategoryEditor api={api} cats={books.categories} kind={kind} initialParent={initialCreateParent} initialName={name} onClose={()=>{if(initialCreateParent)onClose();else C(false)}} onSaved={next=>{onCreated(next);choose(next.id)}}/>;
  const long=roots.length>7||!!open&&available.filter(x=>x.parentId===open).length>7;
  const rows=<>
        {!!q?<>{results.map(c=><React.Fragment key={c.id}><ActionRow label={c.name} caption={c.parentId?index.cats.get(c.parentId)?.name:undefined} icon={categoryIcon(c.name,c.type,c.icon)} selected={chosen===c.id} endIcon={null} onPress={()=>choose(c.id)}/><Rule/></React.Fragment>)}{!results.length&&<View style={{paddingVertical:18}}><Words muted>Không có danh mục phù hợp.</Words></View>}</>:<>
          {roots.slice().sort(order).map(r=>{const group=index.parents.has(r.id),expanded=open===r.id,children=available.filter(c=>c.parentId===r.id&&index.leaf(c)).sort(order);
            return <View key={r.id}><ActionRow label={r.name} icon={categoryIcon(r.name,kind,r.icon)} selected={!group&&r.id===chosen} expanded={group?expanded:undefined} endIcon={group?(expanded?"chevron-up":"chevron-down"):null} onPress={()=>group?O(expanded?null:r.id):choose(r.id)}/>
              {group&&expanded&&<View style={{marginLeft:18,marginBottom:4}}>{children.map(c=><ActionRow key={c.id} label={c.name} indent selected={chosen===c.id} endIcon={null} onPress={()=>choose(c.id)}/>)}{!children.length&&<Words muted size={font.small}>Các mục con đã được lưu trữ.</Words>}</View>}
              <Rule/></View>;})}
          {!roots.length&&<Words muted>Chưa có danh mục. Bạn có thể tạo ngay bên dưới.</Words>}
        </>}
        <ActionRow label="Tạo danh mục" icon="plus" endIcon={null} onPress={()=>{C(true);N(search.trim());}}/>
    </>;
  return <BottomSheet title="Chọn danh mục" onClose={onClose} scroll={!long} large={long}>
    <SearchBox value={search} onChange={S} placeholder="Tìm danh mục"/>
    {long?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:12}}>{rows}</ScrollView>:rows}
  </BottomSheet>;
}
