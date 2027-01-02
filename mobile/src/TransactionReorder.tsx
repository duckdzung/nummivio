import React,{useEffect,useRef,useState} from "react";
import {Platform,StyleSheet,type ScrollView,type ScrollViewProps} from "react-native";
import {DraxScrollView,DraxSnapbackTargetPreset,DraxView,type DraxDragWithReceiverEventData,type DraxSnapData,type DraxSnapEndEventData} from "react-native-drax";
import Animated,{Easing,useAnimatedStyle,useSharedValue,withTiming,type SharedValue} from "react-native-reanimated";
import {scheduleOnRN} from "react-native-worklets";
import "./transaction-reorder.css";
import {BackHandler} from "./back";
import {useReducedMotion} from "./motion";
import {EntryRow,type Group} from "./TransactionRows";
import {dropPosition,placeInDay,slotShift,type DayRow,type MoveTransaction,type TransactionPosition} from "./transactionOrder";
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

export function useTransactionReorder(enabled:boolean,month:string,groups:Group[],onMove:MoveTransaction){
  // On hybrid devices the same gesture recognizer also handles touch scrolling.
  const mouseOnly=Platform.OS==="web"&&typeof window!=="undefined"&&window.matchMedia("(hover: hover) and (pointer: fine)").matches&&!window.matchMedia("(any-pointer: coarse)").matches;
  const source=useRef<string|null>(null);
  const target=useRef<Slot|undefined>(undefined);
  const pending=useRef<{id:string;position:TransactionPosition;landed:()=>void}|undefined>(undefined);
  const ignorePressUntil=useRef(0);
  const [dragging,setDragging]=useState(false),[slot,setSlot]=useState<Slot>();
  const [cancelled,setCancelled]=useState<string|null>(null);
  const [landing,setLanding]=useState<{month:string;groups:Group[];entry:Tx;settled:boolean}>();
  const revealed=useSharedValue(false);
  const lift=useSharedValue(1);
  const visibleLanding=enabled&&landing?.month===month?landing:undefined;
  const settled=landing?.settled===true;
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
  useEffect(()=>()=>pending.current?.landed(),[enabled,month]);
  useEffect(()=>{
    if(!settled||!pending.current)return;
    const frame=requestAnimationFrame(pending.current.landed);
    return()=>cancelAnimationFrame(frame);
  },[settled]);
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
    slot:!landing||visibleLanding&&!settled?slot:undefined,cancelled,busy:!!landing,mouseOnly,dragging,groups:visibleLanding?.groups??groups,
    landingEntry:visibleLanding&&!settled?visibleLanding.entry:undefined,revealed,lift,
    canOpen:()=>!source.current&&!pending.current&&Date.now()>=ignorePressUntil.current,
    start:(id:string)=>{revealed.value=false;lift.value=1;source.current=id;setDragging(true);},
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
      const afterLanding=new Promise<void>(landed=>{pending.current={id:entry.id,position:next.position,landed};});
      setLanding({month,groups,entry,settled:false});
      if(reduceMotion)revealed.value=true;
      // Save immediately; a fast reply must not redraw the ledger during the snap.
      void Promise.all([onMove(entry.id,next.position,{afterLanding}),afterLanding]).finally(completeLanding);
      // At drop, Drax reports the preview corner and its offset from the receiver.
      return {x:event.dragAbsolutePosition.x-event.receiver.receiveOffset.x,
        y:event.dragAbsolutePosition.y-event.receiver.receiveOffset.y+next.top};
    },
    animateSnap:({hoverPosition,toValue,duration,finishedCallback}:DraxSnapData)=>{
      const landing=!!pending.current;
      const timing={duration,easing:Easing.out(Easing.cubic)};
      lift.value=withTiming(0,timing);
      hoverPosition.value=withTiming(toValue,timing,finished=>{
        if(!finished)return;
        // Reveal the mounted row on the UI thread before Drax removes its floating copy.
        if(landing)revealed.value=true;
        scheduleOnRN(finishedCallback,true);
      });
    },
    snapEnd:({dragged}:DraxSnapEndEventData)=>{
      const operation=pending.current;
      if(!operation||operation.id!==dragged.id)return;
      // Put the real list in its landed order independently of when the server replies.
      setLanding(current=>current&&{
        ...current,settled:true,groups:current.groups.map(group=>group.title===current.entry.date
          ?{...group,data:placeInDay(group.data,current.entry,operation.position)}:group)
      });
    },
  };
}

function DestinationSlot({slot,entry,index,revealed,lift}:{slot:Slot;entry?:Tx;index:Index;revealed:SharedValue<boolean>;lift:SharedValue<number>}){
  const placeholder=useTheme().palette.soft;
  const surface=useAnimatedStyle(()=>({opacity:revealed.value?0:lift.value}));
  const contents=useAnimatedStyle(()=>({opacity:revealed.value?1:0}));
  return <Animated.View testID={entry?"transaction-landing-row":"transaction-drop-slot"} pointerEvents="none"
    accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={{position:"absolute",top:slot.top,left:-space.sm,right:-space.sm,height:slot.height,paddingHorizontal:space.sm}}>
    <Animated.View style={[StyleSheet.absoluteFill,{borderRadius:radius.small,backgroundColor:placeholder},surface]}/>
    {entry&&<Animated.View style={contents}><EntryRow entry={entry} index={index}/></Animated.View>}
  </Animated.View>;
}

function DragPreview({width,item,index,lift}:{width?:number;item:Tx;index:Index;lift:SharedValue<number>}){
  const c=useTheme(),fade=useAnimatedStyle(()=>({opacity:lift.value}));
  // Android draws the moving shadow with its native elevation instead of two blur layers.
  const shadow=Platform.OS==="android"?{elevation:10}:{
    boxShadow:c.dark?"0 10px 28px rgba(0, 0, 0, .55), 0 2px 5px rgba(0, 0, 0, .45)":"0 10px 28px rgba(23, 27, 23, .22), 0 2px 5px rgba(23, 27, 23, .15)",
  };
  return <Animated.View testID="transaction-drag-preview" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden
    style={{width:width&&width+2*space.sm,paddingHorizontal:space.sm}}>
    <Animated.View style={[StyleSheet.absoluteFill,{backgroundColor:c.surface,borderRadius:radius.small,...shadow},fade]}/>
    <EntryRow entry={item} index={index}/>
  </Animated.View>;
}

export function DraggableEntry({item,index,rowIndex,open,reorder,enabled}:{
  item:Tx;index:Index;rowIndex:number;open:()=>void;reorder:ReturnType<typeof useTransactionReorder>;enabled:boolean;
}){
  const reduceMotion=useReducedMotion();
  const row={id:item.id,date:item.date,index:rowIndex} satisfies DayRow;
  const slot=reorder.slot;
  const isSource=slot?.source.id===item.id;
  const isAnchor=slot?.position.anchorId===item.id;
  const shift=slot?slotShift({slot,row}):0;
  const shifting=reorder.dragging||!!slot;
  // Move only the contents so Drax can keep measuring stable drop hitboxes.
  const slide=useAnimatedStyle(()=>({transform:[{translateY:!reduceMotion&&shifting?withTiming(shift,{duration:150}):shift}]}));
  const draggable=enabled&&reorder.cancelled!==item.id;
  return <DraxView id={item.id} nativeID={draggable?`ledger-drag-${item.id}`:undefined} payload={row}
    draggable={draggable} receptive pointerEvents={reorder.busy?"none":undefined}
    longPressDelay={reorder.mouseOnly?0:300} animateSnap={!reduceMotion} snapAnimator={reorder.animateSnap} snapDuration={220}
    draggingStyle={{opacity:.4}}
    hoverStyle={{marginLeft:-space.sm}}
    renderHoverContent={({dimensions})=><DragPreview width={dimensions?.width} item={item} index={index} lift={reorder.lift}/>}
    onDragStart={()=>reorder.start(item.id)}
    onDragEnter={reorder.track} onDragOver={reorder.track} onDragExit={reorder.leave}
    onDragEnd={reorder.finish} onDragDrop={event=>reorder.drop(event,reduceMotion)} onSnapEnd={reorder.snapEnd}>
    {/* A new layout position must not inherit the previous position's native transform. */}
    <Animated.View key={rowIndex} style={[shifting?slide:restingRow,isSource&&{opacity:0}]} pointerEvents={isSource?"none":undefined}
      accessibilityElementsHidden={isSource} importantForAccessibility={isSource?"no-hide-descendants":undefined} aria-hidden={isSource}>
      <EntryRow entry={item} index={index} open={open} reorderHint={enabled?(reorder.mouseOnly?"Mở chi tiết hoặc kéo để đổi vị trí trong ngày":"Mở chi tiết hoặc nhấn giữ để kéo trong ngày"):undefined}/>
    </Animated.View>
    {isAnchor&&<DestinationSlot slot={slot} entry={reorder.landingEntry} index={index} revealed={reorder.revealed} lift={reorder.lift}/>}
  </DraxView>;
}

const restingRow={transform:[{translateY:0}]};
