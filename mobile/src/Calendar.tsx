import React,{useState,useRef} from "react";
import {View,Pressable,useWindowDimensions} from "react-native";
import {AppText as Text} from "./Typography";
import {useTheme} from "./theme";
import {Icon} from "./brand";
import {Btn} from "./components";
import {Sheet,Words,IconButton,Rule,SwipeIsolation,useHorizontalSwipe,restoreFocus} from "./LedgerUI";
import {isoLocal,atNoon,validDate,relativeDay,monthLabel,shiftMonth,dayDisplay,money} from "./ledger";

type Bounds={min?:string;max?:string};
const ok=(v:string,b:Bounds)=>(!b.min||v>=b.min)&&(!b.max||v<=b.max);
const clamp=(v:string,b:Bounds)=>b.min&&v<b.min?b.min:b.max&&v>b.max?b.max:v;
const weekdays=["T2","T3","T4","T5","T6","T7","CN"];
// Compact glyphs are a visual cue only; screen reader labels and the list below give exact amounts.
function compact(n:number){return n>=1e9?Number((n/1e9).toFixed(1))+"tỷ":n>=1e6?Number((n/1e6).toFixed(1))+"tr":n>=1e3?Number((n/1e3).toFixed(1))+"k":String(n);}
export type GridProps=Bounds & {month:string;selected:string;onSelect:(date:string)=>void;onMonthChange:(month:string)=>void;dailyAmounts?:Record<string,number>;activeDays?:ReadonlySet<string>;showHeader?:boolean;choosing?:boolean;onChoosingChange?:(value:boolean)=>void};
export function CalendarGrid({month,selected,onSelect,onMonthChange,dailyAmounts,activeDays,min,max,showHeader=true,choosing:controlledChoosing,onChoosingChange}:GridProps){
  const c=useTheme(),{fontScale,width}=useWindowDimensions(),today=isoLocal(), first=atNoon(month+"-01"), firstSlot=(first.getDay()+6)%7;
  const days=new Date(first.getFullYear(),first.getMonth()+1,0,12).getDate();
  const prev=shiftMonth(month,-1),next=shiftMonth(month,1),prevDisabled=!!min&&prev<min.slice(0,7),nextDisabled=!!max&&next>max.slice(0,7);
  const [internal,P]=useState(false),choosing=controlledChoosing??internal;
  const choose=(v:boolean)=>{P(v);onChoosingChange?.(v);};
  const switchMonth=(step:-1|1)=>{if(choosing)return;if(step<0&&!prevDisabled)onMonthChange(prev);else if(step>0&&!nextDisabled)onMonthChange(next);};
  const swipe=useHorizontalSwipe({enabled:!choosing,onStep:switchMonth});
  return <SwipeIsolation><View style={{gap:3}}>
    {choosing?<MonthChooser month={month} min={min?.slice(0,7)} max={max?.slice(0,7)} onSelect={v=>{choose(false);onMonthChange(v);}} onCancel={()=>choose(false)}/>:<>
      {showHeader&&<View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:3}}>
        <IconButton label="Tháng trước" name="back" disabled={prevDisabled} onPress={()=>switchMonth(-1)}/>
        <Pressable accessibilityRole="button" accessibilityLabel={"Chọn tháng, "+monthLabel(month)} accessibilityHint="Chọn nhanh tháng và năm" onPress={()=>choose(true)} style={{flex:1,minHeight:48,alignItems:"center",justifyContent:"center",flexDirection:"row",gap:5}}><Words size={16} weight="700" style={{flexShrink:1,textAlign:"center"}}>{monthLabel(month)}</Words><Icon name="chevron-down" size={15}/></Pressable>
        <IconButton label="Tháng sau" name="next" disabled={nextDisabled} onPress={()=>switchMonth(1)}/>
      </View>}
      <View {...swipe} style={{gap:2,marginHorizontal:width<376?-8:0}}>
        <View style={{flexDirection:"row",paddingBottom:3}}>{weekdays.map(day=><View key={day} style={{flex:1,alignItems:"center"}}><Words muted weight="600" size={12}>{day}</Words></View>)}</View>
        {Array.from({length:showHeader?6:Math.ceil((firstSlot+days)/7)},(_,week)=><View key={week} style={{flexDirection:"row"}}>{weekdays.map((_,i)=>{
          const n=week*7+i-firstSlot+1;
          if(n<=0||n>days){const adjacent=relativeDay(n-1,first);return <View key={i} accessible={false} style={{flex:1,minHeight:dailyAmounts?52:48,alignItems:"center",justifyContent:"center",opacity:.34}}><Words muted size={14}>{Number(adjacent.slice(-2))}</Words></View>;}
          const date=month+"-"+String(n).padStart(2,"0"), picked=selected===date, amt=dailyAmounts?.[date]||0, disabled=!ok(date,{min,max}), isToday=date===today;
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={[dayDisplay(date,true),dailyAmounts&&amt>0?"chi "+money(amt):"",activeDays?.has(date)?"Có giao dịch":""].filter(Boolean).join(", ")} accessibilityState={{selected:picked,disabled}} disabled={disabled} onPress={()=>onSelect(date)} style={({pressed})=>({flex:1,minHeight:dailyAmounts?Math.max(52,36*fontScale):Math.max(48,27*fontScale),alignItems:"center",justifyContent:"center",opacity:disabled?.3:pressed?.6:1,paddingVertical:2})}>
            <View style={{minWidth:Math.min(38,29*fontScale),minHeight:Math.min(38,30*fontScale),paddingHorizontal:4,paddingVertical:4,borderWidth:isToday?1.3:0,borderColor:c.ink,backgroundColor:picked?c.highlight:"transparent",borderRadius:20,justifyContent:"center",alignItems:"center"}}>
              <Text style={{color:c.ink,fontSize:16,fontWeight:picked||isToday?"700":"400"}}>{n}</Text>
            </View>
            {dailyAmounts&&<Text numberOfLines={1} adjustsFontSizeToFit style={{fontSize:10,color:c.muted,fontVariant:["tabular-nums"],maxWidth:"100%"}}>{amt>0?compact(amt):activeDays?.has(date)?"•":" "}</Text>}
          </Pressable>;
        })}</View>)}
      </View>
    </>}
  </View></SwipeIsolation>;
}
export function MonthChooser({month,min,max,onSelect,onCancel}:{month:string;min?:string;max?:string;onSelect:(m:string)=>void;onCancel?:()=>void}){
  const c=useTheme(),[y,Y]=useState(Number(month.slice(0,4))),[yearMode,YM]=useState(false),now=isoLocal().slice(0,7),minY=Number(min?.slice(0,4)||1),maxY=Number(max?.slice(0,4)||9999);
  const start=Math.max(1,y-5);
  const monthCell=(n:number)=>{const k=String(y).padStart(4,"0")+"-"+String(n).padStart(2,"0"),disabled=!ok(k,{min,max});return <Pressable key={n} accessibilityRole="button" accessibilityLabel={monthLabel(k)} accessibilityState={{disabled,selected:k===month}} disabled={disabled} onPress={()=>onSelect(k)} style={{flex:1,alignItems:"center",justifyContent:"center",minHeight:48,borderRadius:8,backgroundColor:k===month?c.highlight:c.surface,opacity:disabled?.32:1}}><Words size={15}>Tháng {n}</Words></Pressable>;};
  return <View style={{gap:8}}><View style={{flexDirection:"row",alignItems:"center",justifyContent:"space-between"}}>
    <IconButton name="back" label={yearMode?"Các năm trước":"Năm trước"} disabled={yearMode?start<=minY:y<=minY} onPress={()=>Y(Math.max(minY,y-(yearMode?12:1)))}/>
    <Pressable accessibilityRole="button" accessibilityLabel={yearMode?"Chọn tháng":"Chọn năm "+y} onPress={()=>YM(!yearMode)} style={{minHeight:48,justifyContent:"center",alignItems:"center",paddingHorizontal:8}}><Words size={18} weight="700">{yearMode?"Chọn năm":y}</Words><Icon name="chevron-down" size={14}/></Pressable>
    <IconButton name="next" label={yearMode?"Các năm sau":"Năm sau"} disabled={yearMode?start+11>=maxY:y>=maxY} onPress={()=>Y(Math.min(maxY,y+(yearMode?12:1)))}/>
  </View>{[0,1,2,3].map(row=><View key={row} style={{flexDirection:"row",gap:5}}>{[0,1,2].map(col=>{
    const n=row*3+col;if(!yearMode)return monthCell(n+1);
    const yr=start+n,disabled=yr<minY||yr>maxY;return <Pressable key={yr} accessibilityRole="button" accessibilityLabel={"Năm "+yr} accessibilityState={{disabled,selected:yr===y}} disabled={disabled} onPress={()=>{Y(yr);YM(false);}} style={{flex:1,minHeight:48,borderRadius:8,backgroundColor:yr===y?c.highlight:c.surface,opacity:disabled?.3:1,alignItems:"center",justifyContent:"center"}}><Words>{yr}</Words></Pressable>;
  })}</View>)}{ok(now,{min,max})&&<Btn title="Về tháng hiện tại" icon="calendar" secondary onPress={()=>onSelect(now)}/>}
  {onCancel&&<Btn title="Quay lại lịch" secondary onPress={onCancel}/>}</View>;
}
type PickerProps=Bounds&{visible:boolean;value:string;onChange:(date:string)=>void;onClose:()=>void};
function PickerBody({value,onChange,onClose,min,max}:Omit<PickerProps,"visible">){
  const today=isoLocal(), initial=clamp(validDate(value)?value:today,{min,max});
  const [draft,D]=useState(initial),[month,M]=useState(initial.slice(0,7)),[choosing,CH]=useState(false),c=useTheme();
  const setDay=(s:string)=>{D(s);M(s.slice(0,7));};
  const longDate=atNoon(draft).toLocaleDateString("vi-VN",{weekday:"long",year:"numeric",month:"long",day:"numeric"});
  const close=()=>{if(choosing)CH(false);else onClose();};
  return <Sheet title="Chọn ngày" onClose={close} footer={<View style={{gap:8}}>
      <Rule/><View style={{paddingTop:3,gap:3}}><View style={{flexDirection:"row",alignItems:"center",gap:8}}><Icon name="check" size={18}/><Words weight="500" style={{flex:1}}>{longDate}</Words></View>{!draft.startsWith(month+"-")&&<Words muted size={12}>Đang xem tháng khác; ngày chọn chưa đổi.</Words>}</View>
      <View style={{flexDirection:"row",gap:8}}><View style={{flex:1}}><Btn title="Hủy" secondary onPress={onClose}/></View><View style={{flex:1.5}}><Btn primary title="Xác nhận" onPress={()=>{onChange(draft);onClose();}}/></View></View>
    </View>}>
    {!choosing&&<View style={{flexDirection:"row",gap:8}}>{([["Hôm nay",today],["Hôm qua",relativeDay(-1)]] as const).map(([l,s])=>{
      const disabled=!ok(s,{min,max});return <Pressable key={l} accessibilityRole="button" accessibilityState={{disabled,selected:draft===s}} disabled={disabled} onPress={()=>setDay(s)} style={{flex:1,minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:8,backgroundColor:draft===s?c.highlight:c.surface,opacity:disabled?.36:1}}><Words size={15} weight="700">{l}</Words></Pressable>;
    })}</View>}
    <CalendarGrid month={month} selected={draft} onMonthChange={M} onSelect={setDay} min={min} max={max} choosing={choosing} onChoosingChange={CH}/>
  </Sheet>;
}
export function DatePicker({visible,...props}:PickerProps){return visible?<PickerBody {...props}/>:null;}
export function CalendarField({label,value,onChange,min,max,stepDays=false,onOpen}:{label:string;value:string;onChange:(s:string)=>void;stepDays?:boolean;onOpen?:()=>void}&Bounds){
 const [show,S]=useState(false),field=useRef<View>(null);return <View style={{flexDirection:"row",alignItems:"center",gap:2}}><View style={{flex:1}}><Pressable ref={field} accessibilityRole="button" accessibilityLabel={label+", "+(validDate(value)?dayDisplay(value,true):"Chọn ngày")} onPress={()=>{onOpen?.();S(true);}} style={{gap:3,minHeight:54,justifyContent:"center"}}><Words size={12.5} muted>{label}</Words><View style={{flexDirection:"row",alignItems:"center",gap:6}}><Icon name="calendar" size={18}/><Words style={{flexShrink:1}} weight="500" size={15}>{validDate(value)?dayDisplay(value):"Chọn ngày"}</Words><Icon name="next" size={14}/></View></Pressable></View>{stepDays&&validDate(value)&&<><IconButton name="back" label="Lùi ngày giao dịch" disabled={!ok(relativeDay(-1,atNoon(value)),{min,max})} onPress={()=>onChange(relativeDay(-1,atNoon(value)))}/><IconButton name="next" label="Tiến ngày giao dịch" disabled={!ok(relativeDay(1,atNoon(value)),{min,max})} onPress={()=>onChange(relativeDay(1,atNoon(value)))}/></>}<DatePicker visible={show} value={value} min={min} max={max} onClose={()=>{S(false);restoreFocus(field.current);}} onChange={onChange}/></View>;
}
