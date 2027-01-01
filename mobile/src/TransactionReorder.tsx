import React,{useEffect,useRef,useState} from "react";
import {Platform,View,type ScrollView,type ScrollViewProps} from "react-native";
import {DraxScrollView,DraxSnapbackTargetPreset,DraxView,type DraxDragWithReceiverEventData} from "react-native-drax";
import "./transaction-reorder.css";
import {BackHandler} from "./back";
import {EntryRow,type Group} from "./TransactionRows";
import {dropPosition,type TransactionPosition} from "./transactionOrder";
import {radius,useTheme} from "./theme";
import type {Index,Tx} from "./ledger";

type DragRow={id:string;date:string;index:number};

export function LedgerDragScroll(props:ScrollViewProps&{ref?:React.Ref<ScrollView>}){
  return <DraxScrollView {...props} style={{flex:1}} autoScrollForwardThreshold={.92} autoScrollBackThreshold={.08} autoScrollJumpRatio={.08}/>;
}

function positionOf({dragged,receiver}:DraxDragWithReceiverEventData){
  return dropPosition(dragged.payload as DragRow,receiver.payload as DragRow,receiver.receiveOffsetRatio.y);
}

export function useTransactionReorder(enabled:boolean,groups:Group[],onMove:(id:string,position:TransactionPosition)=>Promise<boolean>){
  const source=useRef<string|null>(null);
  const target=useRef<TransactionPosition|undefined>(undefined);
  const ignorePressUntil=useRef(0);
  const [dragging,setDragging]=useState(false),[marker,setMarker]=useState<TransactionPosition>();
  const [cancelled,setCancelled]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  function show(next?:TransactionPosition){
    if(target.current?.anchorId===next?.anchorId&&target.current?.placement===next?.placement)return;
    target.current=next;
    setMarker(next);
  }
  function clear(){
    // The release that ends a drag can also dispatch a row click.
    if(source.current)ignorePressUntil.current=Date.now()+150;
    source.current=null;
    setDragging(false);
    show();
  }
  useEffect(()=>{clear();},[enabled,groups]);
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
    marker,cancelled,busy,
    canOpen:()=>!source.current&&Date.now()>=ignorePressUntil.current,
    start:(id:string)=>{source.current=id;setDragging(true);},
    track:(event:DraxDragWithReceiverEventData)=>{
      if(source.current===event.dragged.id)show(positionOf(event));
    },
    clearMarker:()=>show(),
    finish:()=>{clear();setCancelled(null);},
    drop:(event:DraxDragWithReceiverEventData)=>{
      // Drax measures the drop offset from the preview's corner; tracking uses its center.
      const next=source.current===event.dragged.id&&target.current?.anchorId===event.receiver.id?target.current:undefined;
      clear();
      if(!next)return DraxSnapbackTargetPreset.Default;
      setBusy(true);
      void onMove(event.dragged.id,next).finally(()=>setBusy(false));
      return DraxSnapbackTargetPreset.None;
    },
  };
}

export function DraggableEntry({item,index,rowIndex,open,reorder,enabled}:{
  item:Tx;index:Index;rowIndex:number;open:()=>void;reorder:ReturnType<typeof useTransactionReorder>;enabled:boolean;
}){
  const c=useTheme();
  const marker=reorder.marker?.anchorId===item.id?reorder.marker.placement:undefined;
  return <DraxView id={item.id} nativeID={`ledger-drag-${item.id}`} payload={{id:item.id,date:item.date,index:rowIndex} satisfies DragRow}
    draggable={enabled&&!reorder.busy&&reorder.cancelled!==item.id} receptive
    longPressDelay={300} lockDragXPosition
    draggingStyle={{opacity:.35}} hoverStyle={{backgroundColor:c.surface,borderRadius:radius.control,borderWidth:1,borderColor:c.controlBorder,elevation:5,boxShadow:"0px 4px 14px rgba(0, 0, 0, 0.19)"}}
    renderHoverContent={()=> <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" aria-hidden style={{paddingHorizontal:10}}>
      <EntryRow entry={item} index={index}/>
    </View>}
    onDragStart={()=>reorder.start(item.id)}
    onDragEnter={reorder.track} onDragOver={reorder.track} onDragExit={reorder.clearMarker}
    onDragEnd={reorder.finish} onDragDrop={reorder.drop}>
    <EntryRow entry={item} index={index} open={open} reorderHint={enabled}/>
    {marker&&<View testID="transaction-drop-line" pointerEvents="none" style={{position:"absolute",left:0,right:0,...(marker==="BEFORE"?{top:0}:{bottom:0}),borderRadius:2,height:3,backgroundColor:c.action}}/>}
  </DraxView>;
}
