import React,{useEffect,useRef,useState} from "react";
import {Platform,View,type ScrollView,type ScrollViewProps} from "react-native";
import {DraxScrollView,DraxSnapbackTargetPreset,DraxView,type DraxDragWithReceiverEventData,type DraxSnapData,type DraxSnapEndEventData} from "react-native-drax";
import Animated,{useAnimatedStyle,useSharedValue,withTiming,type SharedValue} from "react-native-reanimated";
import {scheduleOnRN} from "react-native-worklets";
import "./transaction-reorder.css";
import {BackHandler} from "./back";
import {useReducedMotion} from "./motion";
import {EntryRow,type Group} from "./TransactionRows";
import {dropPosition,slotShift,type DayRow,type TransactionPosition} from "./transactionOrder";
import {radius,space,useTheme} from "./theme";
import type {Index,Tx} from "./ledger";

type Slot={source:DayRow;position:TransactionPosition;gap:number;height:number;top:number};

export function LedgerDragScroll(props:ScrollViewProps&{ref?:React.Ref<ScrollView>}){
  return <DraxScrollView {...props} style={{flex:1}} autoScrollForwardThreshold={.92} autoScrollBackThreshold={.08} autoScrollJumpRatio={.08}/>;
}

function slotOf({dragged,receiver}:DraxDragWithReceiverEventData):Slot|undefined {
  const source=dragged.payload as DayRow,anchor=receiver.payload as DayRow;
  const position=dropPosition(source,anchor,receiver.receiveOffsetRatio.y);
  const height=dragged.measurements?.height,anchorHeight=receiver.measurements?.height;
  if(!position||!height||!anchorHeight)return;
  const after=position.placement==="AFTER";
  const gap=anchor.index+(after?1:0);
  return {source,position,gap,height,top:(after?anchorHeight:0)-(gap>source.index?height:0)};
}

export function useTransactionReorder(enabled:boolean,month:string,groups:Group[],onMove:(id:string,position:TransactionPosition)=>Promise<boolean>){
  // On hybrid devices the same gesture recognizer also handles touch scrolling.
  const mouseOnly=Platform.OS==="web"&&typeof window!=="undefined"&&window.matchMedia("(hover: hover) and (pointer: fine)").matches&&!window.matchMedia("(any-pointer: coarse)").matches;
  const source=useRef<string|null>(null);
  const target=useRef<Slot|undefined>(undefined);
  const pending=useRef<{id:string;reported:boolean;snapped:boolean}|undefined>(undefined);
  const ignorePressUntil=useRef(0);
  const [dragging,setDragging]=useState(false),[slot,setSlot]=useState<Slot>();
  const [cancelled,setCancelled]=useState<string|null>(null);
  const [landing,setLanding]=useState<{month:string;groups:Group[];entry:Tx}>();
  const revealed=useSharedValue(false);
  const visibleLanding=enabled&&landing?.month===month?landing:undefined;
  function show(next?:Slot){
    const current=target.current;
    if(current?.position.anchorId===next?.position.anchorId&&current?.position.placement===next?.position.placement&&current?.height===next?.height&&current?.top===next?.top)return;
    target.current=next;
    setSlot(next);
  }
  function release(){
    // The release that ends a drag can also dispatch a row click.
    if(source.current)ignorePressUntil.current=Date.now()+150;
    source.current=null;
    setDragging(false);
  }
  function clear(){
    release();
    show();
  }
  function completeLanding(){
    pending.current=undefined;
    setLanding(undefined);
    clear();
  }
  useEffect(()=>{if(!pending.current)clear();},[enabled,groups]);
  useEffect(()=>{
    if(Platform.OS!=="web"||!enabled)return;
    // With pan-y, a touch move would otherwise start scrolling even after Drax lifts the row.
    const stopScroll=(event:TouchEvent)=>{if(source.current&&event.cancelable)event.preventDefault();};
    document.addEventListener("touchmove",stopScroll,{passive:false});
    return()=>document.removeEventListener("touchmove",stopScroll);
  },[enabled]);
  useEffect(()=>{
    if(!dragging)return;
    const back=BackHandler.addEventListener("hardwareBackPress",()=>{
      setCancelled(source.current);
      clear();
      return true;
    });
    return()=>back.remove();
  },[dragging]);
  return {
    slot:!landing||visibleLanding?slot:undefined,cancelled,busy:!!landing,mouseOnly,dragging,groups:visibleLanding?.groups??groups,
    landingEntry:visibleLanding?.entry,revealed,
    canOpen:()=>!source.current&&!pending.current&&Date.now()>=ignorePressUntil.current,
    start:(id:string)=>{revealed.value=false;source.current=id;setDragging(true);},
    track:(event:DraxDragWithReceiverEventData)=>{
      if(source.current===event.dragged.id)show(slotOf(event));
    },
    leave:()=>show(),
    finish:()=>{clear();setCancelled(null);},
    drop:(event:DraxDragWithReceiverEventData,reduceMotion:boolean)=>{
      const next=target.current;
      const entry=next&&source.current===event.dragged.id&&next.position.anchorId===event.receiver.id
        ?groups.find(g=>g.title===next.source.date)?.data[next.source.index]:undefined;
      release();
      if(!next||entry?.id!==event.dragged.id){show();return DraxSnapbackTargetPreset.Default;}
      const operation={id:entry.id,reported:false,snapped:false};
      pending.current=operation;
      setLanding({month,groups,entry});
      if(reduceMotion)revealed.value=true;
      // Keep the shifted list until the card has landed and the server has replied.
      void onMove(entry.id,next.position).finally(()=>{
        operation.reported=true;
        if(operation.snapped)completeLanding();
      });
      // At drop, Drax reports the preview corner and its offset from the receiver.
      return {x:event.dragAbsolutePosition.x-event.receiver.receiveOffset.x,
        y:event.dragAbsolutePosition.y-event.receiver.receiveOffset.y+next.top};
    },
    animateSnap:({hoverPosition,toValue,duration,finishedCallback}:DraxSnapData)=>{
      const landing=!!pending.current;
      hoverPosition.value=withTiming(toValue,{duration},finished=>{
        if(!finished)return;
        // Reveal the mounted row on the UI thread before Drax removes its floating copy.
        if(landing)revealed.value=true;
        scheduleOnRN(finishedCallback,true);
      });
    },
    snapEnd:({dragged}:DraxSnapEndEventData)=>{
      const operation=pending.current;
      if(!operation||operation.id!==dragged.id)return;
      operation.snapped=true;
      if(operation.reported)completeLanding();
    },
  };
}

function DestinationSlot({slot,entry,index,revealed}:{slot:Slot;entry?:Tx;index:Index;revealed:SharedValue<boolean>}){
  const placeholder=useTheme().palette.soft,hasEntry=!!entry;
  const surface=useAnimatedStyle(()=>({backgroundColor:hasEntry&&revealed.value?"transparent":placeholder}));
  const contents=useAnimatedStyle(()=>({opacity:revealed.value?1:0}));
  return <Animated.View testID={entry?"transaction-landing-row":"transaction-drop-slot"} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={[{position:"absolute",top:slot.top,left:-space.sm,right:-space.sm,height:slot.height,borderRadius:radius.small,paddingHorizontal:space.sm},surface]}>
    {entry&&<Animated.View style={contents}><EntryRow entry={entry} index={index}/></Animated.View>}
  </Animated.View>;
}

export function DraggableEntry({item,index,rowIndex,open,reorder,enabled}:{
  item:Tx;index:Index;rowIndex:number;open:()=>void;reorder:ReturnType<typeof useTransactionReorder>;enabled:boolean;
}){
  const c=useTheme();
  const reduceMotion=useReducedMotion();
  const row={id:item.id,date:item.date,index:rowIndex} satisfies DayRow;
  const slot=reorder.slot;
  const isSource=slot?.source.id===item.id;
  const isAnchor=slot?.position.anchorId===item.id;
  const shift=slot?slotShift({slot,row}):0;
  const animate=!reduceMotion&&(reorder.dragging||reorder.busy);
  // Move only the contents so Drax can keep measuring stable drop hitboxes.
  const slide=useAnimatedStyle(()=>({transform:[{translateY:animate?withTiming(shift,{duration:150}):shift}]}));
  const draggable=enabled&&!reorder.busy&&reorder.cancelled!==item.id;
  const shadow=Platform.OS==="android"&&Platform.Version<28?{elevation:10}:{
    boxShadow:c.dark?"0 10px 28px rgba(0, 0, 0, .55), 0 2px 5px rgba(0, 0, 0, .45)":"0 10px 28px rgba(23, 27, 23, .22), 0 2px 5px rgba(23, 27, 23, .15)",
  };
  return <DraxView id={item.id} nativeID={draggable?`ledger-drag-${item.id}`:undefined} payload={row}
    draggable={draggable} receptive
    longPressDelay={reorder.mouseOnly?0:300} animateSnap={!reduceMotion} snapAnimator={reorder.animateSnap} snapDuration={180}
    draggingStyle={{opacity:.4}}
    hoverStyle={{backgroundColor:c.surface,borderRadius:radius.small,marginLeft:-space.sm,...shadow}}
    renderHoverContent={({dimensions})=><View testID="transaction-drag-preview" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
      style={{width:dimensions&&dimensions.width+2*space.sm,paddingHorizontal:space.sm}}>
      <EntryRow entry={item} index={index}/>
    </View>}
    onDragStart={()=>reorder.start(item.id)}
    onDragEnter={reorder.track} onDragOver={reorder.track} onDragExit={reorder.leave}
    onDragEnd={reorder.finish} onDragDrop={event=>reorder.drop(event,reduceMotion)} onSnapEnd={reorder.snapEnd}>
    <Animated.View style={[slide,isSource&&{opacity:0}]} pointerEvents={isSource?"none":undefined}
      accessibilityElementsHidden={isSource} importantForAccessibility={isSource?"no-hide-descendants":undefined} aria-hidden={isSource}>
      <EntryRow entry={item} index={index} open={open} reorderHint={enabled?(reorder.mouseOnly?"Mở chi tiết hoặc kéo để đổi vị trí trong ngày":"Mở chi tiết hoặc nhấn giữ để kéo trong ngày"):undefined}/>
    </Animated.View>
    {isAnchor&&<DestinationSlot slot={slot} entry={reorder.landingEntry} index={index} revealed={reorder.revealed}/>}
  </DraxView>;
}
