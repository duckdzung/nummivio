import React from "react";
import {View,TextInput,Pressable,ScrollView,Modal,Platform,KeyboardAvoidingView,StyleSheet,AccessibilityInfo,findNodeHandle,PanResponder,Keyboard,useWindowDimensions,type ViewStyle} from "react-native";
import {AppText as Text,AppInput} from "./Typography";
import {SafeAreaView} from "react-native-safe-area-context";
import {useTheme} from "./theme";
import {BrandMark,Icon,Wordmark, type IconName} from "./brand";

export function Words({children,size=16,weight="400",muted=false,danger=false,numberOfLines,style,header=false}:{children:React.ReactNode;size?:number;weight?:"400"|"500"|"600"|"700"|"800";muted?:boolean;danger?:boolean;numberOfLines?:number;style?:import("react-native").TextStyle;header?:boolean}){
  const c=useTheme();
  return <Text accessibilityRole={header?"header":undefined} numberOfLines={numberOfLines} style={[{fontSize:size,color:danger?c.danger:muted?c.muted:c.ink,fontWeight:weight,letterSpacing:size>=24?-.8:0},style]}>{children}</Text>;
}
export function Rule(){const c=useTheme();return <View style={{height:StyleSheet.hairlineWidth,backgroundColor:c.border}}/>;}
export function IconButton({label,name,onPress,disabled=false,buttonRef,active=false}:{label:string;name:IconName;onPress:()=>void;disabled?:boolean;buttonRef?:React.Ref<View>;active?:boolean}){
  const c=useTheme();return <Pressable ref={buttonRef} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,...(active?{selected:true}:{})}} disabled={disabled} onPress={onPress} style={({pressed})=>({height:48,width:48,flexShrink:0,alignItems:"center",justifyContent:"center",opacity:disabled?.26:pressed?.6:1})}><View style={{width:38,height:38,borderRadius:12,backgroundColor:active?c.highlight:"transparent",alignItems:"center",justifyContent:"center"}}><Icon name={name} size={22}/>{active&&<View style={{position:"absolute",top:5,right:5,width:6,height:6,borderRadius:3,backgroundColor:c.ink}}/>}</View></Pressable>;
}
export function Heading({title,children,leading,editorial=false,wordmark=false}:{title:string;children?:React.ReactNode;leading?:React.ReactNode;editorial?:boolean;wordmark?:boolean}){
  const {width}=useWindowDimensions();
  return <View style={{flexDirection:"row",minHeight:56,alignItems:"center",justifyContent:"space-between",gap:6}}><View style={{flex:1,flexDirection:"row",alignItems:"center",gap:8,minWidth:0}}>{wordmark?<Wordmark size={width<350?19:24} label={"Nummivio · "+title} header/>:<>{leading||(editorial&&<BrandMark size={21}/>)}<Words header size={editorial?22:24} weight="600" style={{flexShrink:1}}>{title}</Words></>}</View>{children}</View>;
}
export function Segment({options,value,onChange,accent=false,editorial=false}:{options:readonly (readonly [string,string])[];value:string;onChange:(s:string)=>void;accent?:boolean;editorial?:boolean}){
  const c=useTheme();return <View accessibilityRole="tablist" style={editorial?{flexDirection:"row",gap:24,borderBottomWidth:StyleSheet.hairlineWidth,borderColor:c.border}:{flexDirection:"row",backgroundColor:c.surface,padding:3,borderRadius:10}}>{options.map(([key,label])=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:value===key}} onPress={()=>onChange(key)} style={({pressed})=>editorial?({minHeight:48,minWidth:48,alignItems:"center",justifyContent:"center",paddingHorizontal:3,borderBottomWidth:2,borderColor:value===key?c.ink:"transparent",opacity:pressed?.7:1}):({flex:1,minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:7,backgroundColor:value===key?(accent?c.highlight:c.bg):"transparent",opacity:pressed?.7:1,paddingHorizontal:2})}><Words size={14} muted={value!==key} weight={value===key?"600":"400"}>{label}</Words></Pressable>)}</View>;
}
export function ActionRow({label,caption,icon,onPress,endIcon="next",selected,indent=false,disabled=false,danger=false}:{label:string;caption?:string;icon?:IconName;onPress:()=>void;endIcon?:IconName|null;selected?:boolean;indent?:boolean;disabled?:boolean;danger?:boolean}){
  const c=useTheme();return <Pressable accessibilityRole="button" accessibilityLabel={[label,caption].filter(Boolean).join(", ")} accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={({pressed})=>({flexDirection:"row",alignItems:"center",minHeight:50,paddingVertical:9,paddingLeft:indent?16:0,paddingRight:4,gap:10,opacity:disabled?.48:pressed?.64:1,backgroundColor:selected?c.highlight:"transparent",borderRadius:selected?8:0})}>{icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,gap:2}}><Words size={16} weight="500" danger={danger}>{label}</Words>{!!caption&&<Words size={12.5} muted>{caption}</Words>}</View>{endIcon&&<Icon name={endIcon} size={18} color={c.muted}/>}</Pressable>;
}
export function SearchBox({value,onChange,placeholder,autoFocus=false,showIcon=true}:{value:string;onChange:(s:string)=>void;placeholder:string;autoFocus?:boolean;showIcon?:boolean}){
  const c=useTheme();
  return <View style={{flexDirection:"row",alignItems:"center",gap:showIcon?8:0,paddingLeft:12,backgroundColor:c.surface,borderRadius:9,minHeight:48,minWidth:0,overflow:"hidden"}}>
    {showIcon&&<View style={{width:20,flexShrink:0,alignItems:"center"}}><Icon name="search" size={19} color={c.muted}/></View>}
    <AppInput accessibilityLabel={placeholder} autoFocus={autoFocus} autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted} style={{flex:1,flexBasis:0,minWidth:0,color:c.ink,fontSize:16,minHeight:46,paddingVertical:6}}/>
    {!!value&&<IconButton name="close" label="Xóa từ khóa" onPress={()=>onChange("")}/>}
  </View>;
}
export function Sheet({title,onClose,children,footer,scroll=true}:{title:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode;scroll?:boolean}){
  const c=useTheme();const content:ViewStyle={paddingHorizontal:20,paddingBottom:16,gap:12};
  return <ModalLayer close={onClose} body={<SafeAreaView style={{flex:1,backgroundColor:c.bg}}><KeyboardAvoidingView style={{flex:1}} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingLeft:20,paddingRight:10,paddingTop:5}}><Heading title={title}><IconButton label="Đóng" name="close" onPress={onClose}/></Heading></View>
    {scroll?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={content}>{children}</ScrollView>:<View style={[content,{flex:1}]}>{children}</View>}
    {!!footer&&<View style={{paddingHorizontal:20,paddingBottom:10,paddingTop:6,backgroundColor:c.bg}}>{footer}</View>}
  </KeyboardAvoidingView></SafeAreaView>}/>;
}
export function Confirm({title,detail,confirm,action,cancel,danger=false,cancelLabel="Hủy"}:{title:string;detail:string;confirm:string;action:()=>void;cancel:()=>void;danger?:boolean;cancelLabel?:string}){
  const c=useTheme();return <Popup title={title} onClose={cancel}><Words muted>{detail}</Words><View style={{flexDirection:"row",justifyContent:"flex-end",flexWrap:"wrap",gap:9}}><Pressable accessibilityRole="button" onPress={cancel} style={{minHeight:48,paddingHorizontal:10,justifyContent:"center"}}><Words weight="600">{cancelLabel}</Words></Pressable><Pressable accessibilityRole="button" onPress={action} style={{minHeight:48,borderRadius:10,backgroundColor:danger?c.danger:c.ink,paddingHorizontal:15,justifyContent:"center"}}><Text style={{fontSize:16,fontWeight:"700",color:c.bg}}>{confirm}</Text></Pressable></View></Popup>;
}

/** Prefer no animation until the native preference is known. */
export function useReducedMotion(){
  const [reduce,R]=React.useState(true);
  React.useEffect(()=>{let alive=true;
    AccessibilityInfo.isReduceMotionEnabled?.().then(v=>{if(alive)R(v);}).catch(()=>{});
    const sub=AccessibilityInfo.addEventListener?.("reduceMotionChanged",R);
    return ()=>{alive=false;sub?.remove();};
  },[]);
  return reduce;
}
type Layer={id:string;body:React.ReactNode;close:()=>void;transparent:boolean};
type ModalStack={put:(layer:Layer)=>void;remove:(id:string)=>void};
const Stack=React.createContext<ModalStack|null>(null);
function LayerPortal({stack,body,close,transparent}:{stack:ModalStack;body:React.ReactNode;close:()=>void;transparent:boolean}){
  const id=React.useId();
  React.useLayoutEffect(()=>{stack.put({id,body,close,transparent});},[id,stack,body,close,transparent]);
  React.useLayoutEffect(()=>()=>stack.remove(id),[id,stack]);
  return null;
}
/** The lower layer stays mounted; opaque screens hide it, transparent popups retain the backdrop. */
function LayerSurface({children,active,occluded,base=false}:{children:React.ReactNode;active:boolean;occluded:boolean;base?:boolean}){
  const host=React.useRef<View>(null);
  React.useLayoutEffect(()=>{
    if(Platform.OS!=="web"||!host.current)return;
    const el=host.current as unknown as HTMLElement;
    if(!active&&el.contains?.(document.activeElement)){(document.activeElement as HTMLElement|null)?.blur?.();}
    el.inert=!active;
  },[active]);
  return <View ref={host} aria-hidden={!active} accessibilityElementsHidden={!active} importantForAccessibility={active?"auto":"no-hide-descendants"} accessibilityViewIsModal={active} pointerEvents={active?"auto":"none"} style={[base?{flex:1}:StyleSheet.absoluteFillObject,{display:occluded?"none":"flex"}]}>{children}</View>;
}
/** Nested sheets replace the visible layer in the existing native modal; one back stack, no modal stacking. */
function ModalRoot({body,close,transparent=false}:{body:React.ReactNode;close:()=>void;transparent?:boolean}){
  const reduce=useReducedMotion(),[layers,L]=React.useState<Layer[]>([]);
  const stack=React.useMemo<ModalStack>(()=>({
    put:layer=>L(xs=>{const index=xs.findIndex(x=>x.id===layer.id);if(index<0)return [...xs,layer];const updated=xs.slice();updated[index]=layer;return updated;}),
    remove:id=>L(xs=>xs.filter(x=>x.id!==id)),
  }),[]);
  const back=()=>{(layers[layers.length-1]?.close||close)();};
  return <Modal visible transparent={transparent} animationType={reduce?"none":"fade"} presentationStyle={transparent?"overFullScreen":"fullScreen"} onRequestClose={back}>
    <Stack.Provider value={stack}>
      <View style={{flex:1}} accessibilityViewIsModal>
        <LayerSurface base active={!layers.length} occluded={layers.some(x=>!x.transparent)}>{body}</LayerSurface>
        {layers.map((layer,i)=><LayerSurface key={layer.id} active={i===layers.length-1} occluded={layers.slice(i+1).some(x=>!x.transparent)}>{layer.body}</LayerSurface>)}
      </View>
    </Stack.Provider>
  </Modal>;
}
function ModalLayer({body,close,transparent=false}:{body:React.ReactNode;close:()=>void;transparent?:boolean}){
  const stack=React.useContext(Stack);
  return stack?<LayerPortal stack={stack} body={body} close={close} transparent={transparent}/>:<ModalRoot body={body} close={close} transparent={transparent}/>;
}
export function Popup({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
  const c=useTheme();return <ModalLayer transparent close={onClose} body={<View style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,.38)",padding:20}}><Pressable accessibilityRole="button" accessibilityLabel="Đóng hộp thoại" onPress={onClose} style={StyleSheet.absoluteFillObject}/><View style={{width:"100%",maxWidth:420,maxHeight:"94%",backgroundColor:c.bg,borderRadius:16,padding:18,gap:12}}><Words size={21} header weight="700">{title}</Words><ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{gap:12}}>{children}</ScrollView></View></View>}/>;
}
/** Compact bottom-aligned amount sheet, shared in native and web modal stack. */
export function BottomSheet({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
  const c=useTheme(),{height}=useWindowDimensions();
  return <ModalLayer transparent close={onClose} body={<View style={{flex:1,justifyContent:"flex-end",backgroundColor:"rgba(0,0,0,.38)"}}>
    <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng nhập" onPress={onClose} style={StyleSheet.absoluteFillObject}/>
    <SafeAreaView edges={["bottom"]} style={{backgroundColor:c.bg,borderTopLeftRadius:20,borderTopRightRadius:20,maxHeight:Math.max(220,height*.94),paddingTop:5,paddingHorizontal:14,paddingBottom:8}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:6,paddingHorizontal:4}}><Words size={20} weight="700" header style={{flex:1}}>{title}</Words><IconButton name="close" label="Đóng" onPress={onClose}/></View>
      <ScrollView keyboardShouldPersistTaps="handled" bounces={false} style={{flexShrink:1,flexGrow:0}} contentContainerStyle={{gap:8,paddingBottom:2}}>{children}</ScrollView>
    </SafeAreaView>
  </View>}/>;
}
export function restoreFocus(node:unknown){
  requestAnimationFrame(()=>{if(Platform.OS==="web"){(node as {focus?:()=>void}|null)?.focus?.();return;}const tag=findNodeHandle(node as React.Component|null);if(tag)AccessibilityInfo.setAccessibilityFocus?.(tag);});
}

/** Only deliberate, primarily horizontal movement is claimed. The root ignores native edge-back. */
const SwipeBlock=React.createContext<(()=>void)|null>(null);
export const SwipeIsolationProvider=SwipeBlock.Provider;
export function SwipeIsolation({children}:{children:React.ReactNode}){
  const block=React.useContext(SwipeBlock);return <View testID="swipe-isolation" onTouchStart={()=>block?.()}>{children}</View>;
}
export function useHorizontalSwipe({enabled,onStep,root=false,blocked}:{enabled:boolean;onStep:(step:-1|1)=>void;root?:boolean;blocked?:React.MutableRefObject<boolean>}){
  const {width}=useWindowDimensions(),state=React.useRef({enabled,onStep,width}),startX=React.useRef<number|undefined>(undefined);
  state.current={enabled,onStep,width};
  const pan=React.useMemo(()=>PanResponder.create({
    onStartShouldSetPanResponderCapture:e=>{startX.current=e.nativeEvent.pageX;if(root&&blocked)blocked.current=false;return false;},
    onMoveShouldSetPanResponder:(_,g)=>{
      const x=state.current,first=Number.isFinite(startX.current)?startX.current!:g.moveX-g.dx;
      if(!x.enabled||root&&blocked?.current||root&&(first<24||first>x.width-24)||root&&(Keyboard.isVisible?.()||TextInput.State?.currentlyFocusedInput?.()))return false;
      return (g.numberActiveTouches??1)<=1&&Math.abs(g.dx)>18&&Math.abs(g.dx)>Math.abs(g.dy)*1.8;
    },
    onPanResponderRelease:(_,g)=>{
      if(state.current.enabled&&Math.abs(g.dx)>=Math.max(44,state.current.width*.14)&&Math.abs(g.dx)>Math.abs(g.dy)*1.5)state.current.onStep(g.dx<0?1:-1);
    },
    onPanResponderTerminationRequest:()=>true,
  }),[root,blocked]);
  return pan.panHandlers;
}
