import React,{useState} from "react";
import {View,Text,Pressable} from "react-native";
import {useTheme} from "./theme";
import {Icon} from "./brand";
import {Btn} from "./components";
import {Sheet,Words,IconButton,Rule} from "./LedgerUI";
import {isoLocal,atNoon,validDate,relativeDay,monthLabel,shiftMonth,dayDisplay,money} from "./ledger";

type Bounds={min?:string;max?:string};
const ok=(v:string,b:Bounds)=>(!b.min||v>=b.min)&&(!b.max||v<=b.max);
const clamp=(v:string,b:Bounds)=>b.min&&v<b.min?b.min:b.max&&v>b.max?b.max:v;
const weekdays=["T2","T3","T4","T5","T6","T7","CN"];
// Compact glyphs are a visual cue only; screen reader labels and the list below give exact amounts.
function compact(n:number){return n>=1e9?Number((n/1e9).toFixed(1))+"tỷ":n>=1e6?Number((n/1e6).toFixed(1))+"tr":n>=1e3?Number((n/1e3).toFixed(1))+"k":String(n);}
export type GridProps=Bounds & {month:string;selected:string;onSelect:(date:string)=>void;onMonthChange:(month:string)=>void;dailyAmounts?:Record<string,number>;activeDays?:ReadonlySet<string>};
export function CalendarGrid({month,selected,onSelect,onMonthChange,dailyAmounts,activeDays,min,max}:GridProps){
  const c=useTheme(), today=isoLocal(), first=atNoon(month+"-01"), firstSlot=(first.getDay()+6)%7;
  const days=new Date(first.getFullYear(),first.getMonth()+1,0,12).getDate();
  const prev=shiftMonth(month,-1),next=shiftMonth(month,1),prevDisabled=!!min&&prev<min.slice(0,7),nextDisabled=!!max&&next>max.slice(0,7);
  const [choosing,P]=useState(false);
  return <View style={{gap:5}}>
    <View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
      <IconButton label="Tháng trước" name="back" disabled={prevDisabled} onPress={()=>onMonthChange(prev)}/>
      <Pressable accessibilityRole="button" accessibilityLabel={"Chọn tháng, "+monthLabel(month)} onPress={()=>P(true)} style={{minHeight:46,justifyContent:"center",paddingHorizontal:8}}><Words size={18} weight="700">{monthLabel(month)}</Words></Pressable>
      <IconButton label="Tháng sau" name="next" disabled={nextDisabled} onPress={()=>onMonthChange(next)}/>
    </View>
    {choosing?<MonthChooser month={month} min={min?.slice(0,7)} max={max?.slice(0,7)} onSelect={v=>{P(false);onMonthChange(v);}} onCancel={()=>P(false)}/>:<>
      <View style={{flexDirection:"row",paddingBottom:3}}>{weekdays.map(day=><View key={day} style={{flex:1,alignItems:"center"}}><Words muted weight="600" size={12}>{day}</Words></View>)}</View>
      {Array.from({length:Math.ceil((days+firstSlot)/7)},(_,week)=><View key={week} style={{flexDirection:"row"}}>{weekdays.map((_,i)=>{
        const n=week*7+i-firstSlot+1;
        if(n<=0||n>days)return <View key={i} style={{flex:1}}/>;
        const date=month+"-"+String(n).padStart(2,"0"), picked=selected===date, amt=dailyAmounts?.[date]||0, disabled=!ok(date,{min,max});
        return <Pressable key={i} accessibilityRole="button" accessibilityLabel={[dayDisplay(date,true),dailyAmounts&&amt>0?"chi "+money(amt):"",activeDays?.has(date)?"Có giao dịch":""].filter(Boolean).join(", ")} accessibilityState={{selected:picked,disabled}} disabled={disabled} onPress={()=>onSelect(date)} style={({pressed})=>({flex:1,minHeight:dailyAmounts?55:48,alignItems:"center",justifyContent:"center",opacity:disabled?.3:pressed?.6:1,backgroundColor:picked?c.highlight:"transparent",borderRadius:dailyAmounts?9:22})}>
          <Text style={{color:c.ink,fontSize:17,fontWeight:picked||date===today?"700":"400",textDecorationLine:date===today&&!picked?"underline":undefined}}>{n}</Text>
          {dailyAmounts&&<Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:10,color:c.muted,fontVariant:["tabular-nums"]}}>{amt>0?compact(amt):activeDays?.has(date)?"•":" "}</Text>}
        </Pressable>;
      })}</View>)}
    </>}
  </View>;
}
export function MonthChooser({month,min,max,onSelect,onCancel}:{month:string;min?:string;max?:string;onSelect:(m:string)=>void;onCancel?:()=>void}){
  const c=useTheme(),[y,Y]=useState(Number(month.slice(0,4))),now=isoLocal().slice(0,7);
  return <View style={{gap:8}}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
    <IconButton name="back" label="Năm trước" disabled={y<=Number(min?.slice(0,4)||1)} onPress={()=>Y(y-1)}/><Words size={20} weight="700">{y}</Words><IconButton name="next" label="Năm sau" disabled={y>=Number(max?.slice(0,4)||9999)} onPress={()=>Y(y+1)}/>
  </View>{[0,1,2,3].map(row=><View key={row} style={{flexDirection:"row",gap:5}}>{[1,2,3].map(col=>{
    const n=row*3+col,k=String(y).padStart(4,"0")+"-"+String(n).padStart(2,"0"),disabled=!ok(k,{min,max});
    return <Pressable key={n} accessibilityRole="button" accessibilityLabel={monthLabel(k)} accessibilityState={{disabled,selected:k===month}} disabled={disabled} onPress={()=>onSelect(k)} style={{flex:1,alignItems:"center",justifyContent:"center",minHeight:48,borderRadius:8,backgroundColor:k===month?c.highlight:c.surface,opacity:disabled?.32:1}}><Words size={15}>Tháng {n}</Words></Pressable>;
  })}</View>)}{ok(now,{min,max})&&<Btn title="Về tháng hiện tại" icon="calendar" secondary onPress={()=>onSelect(now)}/>}
  {onCancel&&<Btn title="Quay lại lịch" secondary onPress={onCancel}/>}</View>;
}
type PickerProps=Bounds&{visible:boolean;value:string;onChange:(date:string)=>void;onClose:()=>void};
function PickerBody({value,onChange,onClose,min,max}:Omit<PickerProps,"visible">){
  const today=isoLocal(), initial=clamp(validDate(value)?value:today,{min,max});
  const [draft,D]=useState(initial),[month,M]=useState(initial.slice(0,7)),c=useTheme();
  const setDay=(s:string)=>{D(s);M(s.slice(0,7));};
  const longDate=atNoon(draft).toLocaleDateString("vi-VN",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
  return <Sheet title="Chọn ngày" onClose={onClose} footer={<View style={{gap:10}}><Rule/><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}><View style={{flex:1,gap:4}}><Words muted size={13} weight="600">Ngày đã chọn</Words><Words weight="600">{longDate}</Words></View><IconButton label="Lùi một ngày" name="back" disabled={!ok(relativeDay(-1,atNoon(draft)),{min,max})} onPress={()=>setDay(relativeDay(-1,atNoon(draft)))}/><IconButton label="Tiến một ngày" name="next" disabled={!ok(relativeDay(1,atNoon(draft)),{min,max})} onPress={()=>setDay(relativeDay(1,atNoon(draft)))}/></View><Btn primary title="Xác nhận" onPress={()=>{onChange(draft);onClose();}}/></View>}>
    <View style={{flexDirection:"row",gap:8}}>{([["Hôm nay",today],["Hôm qua",relativeDay(-1)]] as const).map(([l,s])=>{
      const disabled=!ok(s,{min,max});return <Pressable key={l} accessibilityRole="button" accessibilityState={{disabled,selected:draft===s}} disabled={disabled} onPress={()=>setDay(s)} style={{flex:1,minHeight:46,alignItems:"center",justifyContent:"center",borderRadius:9,backgroundColor:draft===s?c.highlight:c.surface,opacity:disabled?.36:1}}><Words size={15} weight="700">{l}</Words></Pressable>;
    })}</View>
    <CalendarGrid month={month} selected={draft} onMonthChange={M} onSelect={setDay} min={min} max={max}/>
  </Sheet>;
}
export function DatePicker({visible,...props}:PickerProps){return visible?<PickerBody {...props}/>:null;}
export function CalendarField({label,value,onChange,min,max,stepDays=false}:{label:string;value:string;onChange:(s:string)=>void;stepDays?:boolean}&Bounds){
 const [show,S]=useState(false);return <View style={{flexDirection:"row",alignItems:"center",gap:2}}><View style={{flex:1}}><Pressable accessibilityRole="button" accessibilityLabel={label+", "+(validDate(value)?dayDisplay(value,true):"Chọn ngày")} onPress={()=>S(true)} style={{gap:5,minHeight:53,justifyContent:"center"}}><Words size={13} muted weight="600">{label}</Words><View style={{flexDirection:"row",alignItems:"center",gap:6}}><Icon name="calendar" size={18}/><Words style={{flexShrink:1}} weight="600" size={15}>{validDate(value)?dayDisplay(value):"Chọn ngày"}</Words><Icon name="next" size={14}/></View></Pressable></View>{stepDays&&validDate(value)&&<><IconButton name="back" label="Lùi ngày giao dịch" disabled={!ok(relativeDay(-1,atNoon(value)),{min,max})} onPress={()=>onChange(relativeDay(-1,atNoon(value)))}/><IconButton name="next" label="Tiến ngày giao dịch" disabled={!ok(relativeDay(1,atNoon(value)),{min,max})} onPress={()=>onChange(relativeDay(1,atNoon(value)))}/></>}<DatePicker visible={show} value={value} min={min} max={max} onClose={()=>S(false)} onChange={onChange}/></View>;
}
