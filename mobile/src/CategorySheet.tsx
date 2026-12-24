import React,{useState,useMemo,useRef} from "react";
import {ScrollView,View,Keyboard} from "react-native";
import type {ApiClient} from "./api";
import {Field,Btn} from "./components";
import {categoryIcon} from "./brand";
import {Sheet,Words,ActionRow,Rule,SearchBox,Segment} from "./LedgerUI";
import {makeIndex,normalizeSearch,recentLeaves,type Books,type Category} from "./ledger";

/** The parent row expands inline. Only an active final node can be posted to. */
export function CategorySheet({api,books,kind,chosen,onSelect,onClose,onCreated}:{api:ApiClient;books:Books;kind:string;chosen:string;onSelect:(id:string)=>void;onClose:()=>void;onCreated:(c:Category)=>void}){
  const index=useMemo(()=>makeIndex(books),[books]);
  const [open,O]=useState<string|null>(index.cats.get(chosen)?.parentId||null),[search,S]=useState("");
  const [create,C]=useState(false),[child,H]=useState(false),[pId,P]=useState(""),[pName,G]=useState(""),[name,N]=useState("");
  const [error,E]=useState(""),[saving,B]=useState(false),lock=useRef(false);
  const available=books.categories.filter(c=>c.type===kind&&!c.archived);
  const roots=available.filter(c=>!c.parentId);
  const order=(a:Category,b:Category)=>a.name.localeCompare(b.name,"vi");
  const recent=recentLeaves(books.transactions,kind,index,3), q=normalizeSearch(search);
  const groupParents=roots.filter(r=>index.parents.has(r.id));
  const results=available.filter(c=>index.leaf(c)&&normalizeSearch(index.path(c.id)).includes(q)).sort(order);
  const choose=(id:string)=>{if(lock.current)return;Keyboard.dismiss();onSelect(id);onClose();};
  const stopCreate=()=>{if(lock.current)return;C(false);E("");N("");G("");P("");H(false);};
  async function save(){
    if(lock.current)return;lock.current=true;B(true);E("");
    try{
      const title=name.trim();let parent=child?pId:"";
      if(!title)throw Error("Nhập tên danh mục.");
      if(child&&!parent)throw Error("Chọn danh mục cha hoặc tạo nhóm mới.");
      if(child&&parent==="__new"){
        const titleP=pName.trim();if(!titleP)throw Error("Nhập tên nhóm mới.");
        if(normalizeSearch(titleP)===normalizeSearch(title))throw Error("Chọn tên mục con khác tên nhóm.");
        if(roots.some(c=>normalizeSearch(c.name)===normalizeSearch(titleP)))throw Error("Nhóm đã có trong danh sách. Hãy chọn nhóm đó.");
        const group=await api.post<Category>("/categories",{type:kind,name:titleP,icon:categoryIcon(titleP,kind),parentId:null});
        // Retain the created parent in this same sheet if the child write needs retrying.
        onCreated(group);parent=group.id;P(group.id);
      }
      if(available.some(c=>(c.parentId||"")===parent&&normalizeSearch(c.name)===normalizeSearch(title)))throw Error("Đã có danh mục cùng tên ở cấp này.");
      const next=await api.post<Category>("/categories",{type:kind,name:title,icon:categoryIcon(title,kind),parentId:parent||null});
      onCreated(next);Keyboard.dismiss();onSelect(next.id);onClose();
    }catch(e){E((e as Error).message);}finally{lock.current=false;B(false);}
  }
  return <Sheet title={create?"Tạo danh mục":"Chọn danh mục"} onClose={create?stopCreate:onClose} scroll={false}>
    {create?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{gap:14,paddingBottom:18}}>
      <Segment options={[[ "standalone","Độc lập" ],["child","Danh mục con"]]} value={child?"child":"standalone"} onChange={v=>{if(!saving){H(v==="child");E("");}}}/>
      {child&&<><Words muted size={13} weight="600">Danh mục cha</Words>{roots.slice().sort(order).map(r=><ActionRow key={r.id} label={r.name} icon={categoryIcon(r.name,r.type,r.icon)} selected={pId===r.id} endIcon={pId===r.id?"check":null} disabled={saving} onPress={()=>P(r.id)}/>)}<ActionRow label="Tạo nhóm mới" icon="plus" selected={pId==="__new"} endIcon={pId==="__new"?"check":null} disabled={saving} onPress={()=>P("__new")}/>{pId==="__new"&&<Field label="Tên nhóm mới" value={pName} maxLength={100} onChangeText={G} editable={!saving} placeholder="Ví dụ: Ăn uống"/>}{!!pId&&pId!=="__new"&&!groupParents.some(r=>r.id===pId)&&<Words muted size={13}>Khi có mục con, nhóm cha sẽ không còn là lựa chọn khi ghi khoản mới. Lịch sử cũ không đổi.</Words>}</>}
      <Field label={child?"Tên danh mục con":"Tên danh mục"} value={name} maxLength={100} onChangeText={N} editable={!saving} placeholder={child?"Ví dụ: Cà phê":"Ví dụ: Sách"}/>
      {!!error&&<Words danger>{error}</Words>}
      <Btn primary title={saving?"Đang tạo…":"Tạo và chọn"} onPress={()=>void save()} disabled={saving}/>
      <Btn title="Quay lại danh sách" secondary disabled={saving} onPress={stopCreate}/>
    </ScrollView>:<>
      <SearchBox value={search} onChange={S} placeholder="Tìm tên hoặc danh mục con"/>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{paddingBottom:20}}>
        {!!q?<><Words muted size={13} weight="600">Kết quả tìm kiếm</Words>{results.map(c=><React.Fragment key={c.id}><ActionRow label={c.name} caption={c.parentId?index.cats.get(c.parentId)?.name:undefined} icon={categoryIcon(c.name,c.type,c.icon)} endIcon={chosen===c.id?"check":null} onPress={()=>choose(c.id)}/><Rule/></React.Fragment>)}{!results.length&&<View style={{paddingVertical:18}}><Words muted>Không có danh mục phù hợp.</Words></View>}</>:<>
          {!!recent.length&&<><Words muted size={13} weight="600">Gần đây</Words>{recent.map(c=><React.Fragment key={c.id}><ActionRow label={c.name} caption={c.parentId?index.cats.get(c.parentId)?.name:undefined} icon={categoryIcon(c.name,kind,c.icon)} endIcon={chosen===c.id?"check":null} onPress={()=>choose(c.id)}/><Rule/></React.Fragment>)}</>}
          <View style={{paddingTop:16,paddingBottom:4}}><Words muted size={13} weight="600">Tất cả danh mục {kind==="INCOME"?"thu":"chi"}</Words></View>
          {roots.slice().sort(order).map(r=>{const group=index.parents.has(r.id),expanded=open===r.id,children=available.filter(c=>c.parentId===r.id&&index.leaf(c)).sort(order);
            return <View key={r.id}><ActionRow label={r.name} icon={categoryIcon(r.name,kind,r.icon)} selected={!group&&r.id===chosen} endIcon={group?(expanded?"chevron-up":"next"):r.id===chosen?"check":null} onPress={()=>group?O(expanded?null:r.id):choose(r.id)}/>
              {group&&expanded&&<View style={{marginLeft:18,marginBottom:4}}>{children.map(c=><ActionRow key={c.id} label={c.name} indent selected={chosen===c.id} endIcon={chosen===c.id?"check":null} onPress={()=>choose(c.id)}/>)}{!children.length&&<Words muted size={13}>Các mục con đã được lưu trữ.</Words>}</View>}
              <Rule/></View>;})}
          {!roots.length&&<Words muted>Chưa có danh mục. Bạn có thể tạo ngay bên dưới.</Words>}
        </>}
        <ActionRow label="Tạo danh mục" icon="plus" endIcon={null} onPress={()=>{C(true);N(search.trim());E("");}}/>
      </ScrollView>
    </>}
  </Sheet>;
}
