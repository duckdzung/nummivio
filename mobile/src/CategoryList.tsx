import React,{useMemo,useState} from "react";
import {View} from "react-native";
import {Pressable} from "./Pressable";
import {categoryIcon,Icon} from "./brand";
import {ActionRow,IconButton,Words} from "./LedgerUI";
import {categoryIndex,searchWords,type Category} from "./ledger";
import {font,radius,space,useTheme} from "./theme";

type ListMode =
  | {mode:"manage";edit:(cat:Category)=>void}
  | {mode:"pick";chosen:string;choose:(id:string)=>void};

type Props=ListMode & {
  cats:Category[];kind:string;query:string;open:string;
  expand:(id:string)=>void;addChild:(parentId:string)=>void;
};

const byName=(a:Category,b:Category)=>a.name.localeCompare(b.name,"vi");

export function CategoryList(props:Props){
  const {cats,kind,query,open,expand,addChild}=props;
  const theme=useTheme(),[showArchive,setShowArchive]=useState(false);
  const index=useMemo(()=>categoryIndex(cats),[cats]);
  const searching=!!query.trim(),managing=props.mode==="manage";
  const chosen=props.mode==="pick"?props.chosen:"";
  const active=cats.filter(c=>c.type===kind&&!c.archived).sort(byName);
  const matches=(cat:Category)=>searchWords({text:index.path(cat.id),query});
  const archived=managing?cats.filter(c=>c.type===kind&&c.archived&&matches(c)).sort(byName):[];
  const children=new Map<string,Category[]>();
  for(const cat of active){
    if(!cat.parentId||!index.leaf(cat)||!matches(cat))continue;
    const siblings=children.get(cat.parentId)??[];
    siblings.push(cat);
    children.set(cat.parentId,siblings);
  }
  const roots=active.filter(c=>!c.parentId&&(matches(c)||children.has(c.id)));

  function row(cat:Category,groupSize?:number){
    const group=groupSize!==undefined;
    const expanded=group&&(searching||open===cat.id);
    const picked=!managing&&chosen===cat.id&&!group;
    const child=!!cat.parentId;
    const caption=group?(groupSize===0?"Đã lưu trữ hết mục con":groupSize+(searching?" mục phù hợp":" mục con")):"";
    const activate=()=>{
      if(group)expand(expanded?"":cat.id);
      else if(props.mode==="manage")props.edit(cat);
      else props.choose(cat.id);
    };
    const label=[index.path(cat.id),caption].filter(Boolean).join(", ");
    const body=<>
      <View style={{width:child?28:36,height:child?28:36,borderRadius:radius.control,
        backgroundColor:child?"transparent":expanded?theme.highlight:theme.surface,alignItems:"center",justifyContent:"center"}}>
        <Icon name={categoryIcon(cat.name,kind,cat.icon)} size={child?19:21} color={expanded?theme.action:theme.ink}/>
      </View>
      <View style={{flex:1,minWidth:0,gap:space.xxs}}>
        <Words weight={picked||expanded?"600":child?"400":"500"}>{cat.name}</Words>
        {!!caption&&<Words muted size={font.small}>{caption}</Words>}
      </View>
      {group&&!searching?<Icon name={expanded?"chevron-up":"chevron-down"} size={17} color={theme.muted}/>:
        picked?<Icon name="check" size={20} color={theme.action}/>:
        managing&&!group?<Icon name="next" size={15} color={theme.muted}/>:null}
    </>;
    const style={flex:1,minWidth:0,minHeight:child?50:60,paddingVertical:space.sm,paddingHorizontal:space.sm,
      flexDirection:"row" as const,alignItems:"center" as const,gap:space.sm,
      borderRadius:radius.control,backgroundColor:picked?theme.highlight:"transparent"};
    return <View style={{flexDirection:"row",alignItems:"center"}}>
      {searching&&group?<View style={style}>{body}</View>:
        <Pressable accessibilityRole="button" accessibilityLabel={label}
          accessibilityState={group?{expanded}:managing?{}:{selected:picked}} onPress={activate}
          style={({pressed})=>[style,{opacity:pressed?.6:1}]}>{body}</Pressable>}
      {props.mode==="manage"&&group&&expanded&&<IconButton label={"Sửa nhóm "+cat.name} name="edit" onPress={()=>props.edit(cat)}/>}
    </View>;
  }

  return <View>
    {roots.map(root=>{
      const group=index.parents.has(root.id),kids=children.get(root.id)??[];
      return <View key={root.id} style={{borderBottomWidth:.5,borderColor:theme.palette.soft}}>
        {row(root,group?kids.length:undefined)}
        {group&&(searching||open===root.id)&&<View style={{marginLeft:25,paddingLeft:space.sm,borderLeftWidth:2,borderColor:theme.palette.soft,marginBottom:space.sm}}>
          {kids.map(child=><View key={child.id}>{row(child)}</View>)}
          {(!searching||matches(root))&&<Pressable accessibilityRole="button" accessibilityLabel={"Thêm mục con vào "+root.name}
            onPress={()=>addChild(root.id)} style={({pressed})=>({minHeight:48,flexDirection:"row",alignItems:"center",gap:space.md,paddingLeft:12,opacity:pressed?.65:1})}>
            <Icon name="plus" size={20} color={theme.action}/><Words weight="600" size={font.label} style={{color:theme.action,flexShrink:1}}>Thêm mục con</Words>
          </Pressable>}
        </View>}
      </View>;
    })}
    {!roots.length&&(!searching||!archived.length)&&<View style={{paddingVertical:space.xxl,alignItems:"center",gap:space.sm}}>
      <Icon name={searching?"search":"category"} size={28} color={theme.muted}/>
      <Words weight="500">{searching?"Không tìm thấy danh mục":kind==="INCOME"?"Chưa có danh mục thu":"Chưa có danh mục chi"}</Words>
      {searching&&<Words muted size={font.label}>Thử tên nhóm hoặc tên mục con.</Words>}
    </View>}
    {props.mode==="manage"&&archived.length>0&&<View style={{marginTop:space.md}}>
      {searching?<Words muted size={font.label} weight="600">Đã lưu trữ</Words>:
        <ActionRow label={"Đã lưu trữ ("+archived.length+")"} icon="archive" expanded={showArchive}
          endIcon={showArchive?"chevron-up":"chevron-down"} onPress={()=>setShowArchive(v=>!v)}/>}
      {(searching||showArchive)&&archived.map(cat=><ActionRow key={cat.id} label={index.path(cat.id)} indent
        icon={categoryIcon(cat.name,cat.type,cat.icon)} onPress={()=>props.edit(cat)}/>)}
    </View>}
  </View>;
}
