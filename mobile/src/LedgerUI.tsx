import React from "react";
import {View,TextInput,ScrollView,Modal,Animated,Platform,KeyboardAvoidingView,StyleSheet,AccessibilityInfo,findNodeHandle,PanResponder,Keyboard,useWindowDimensions,type ViewStyle} from "react-native";
import {Pressable} from "./Pressable";
import {AppText as Text,AppInput} from "./Typography";
import {SafeAreaView} from "react-native-safe-area-context";
import {useTheme,contentWidth,contentFrame,font,space,radius} from "./theme";
import {Icon,Wordmark,type IconName} from "./brand";
import {BackHandler} from "./back";
import {useDesktop} from "./layout";
import {MotionSurface,CoveredProvider,useReducedMotion,useIsMountedLayer} from "./motion";
export {useReducedMotion} from "./motion";

export function Words({children,size=font.body,weight="400",muted=false,danger=false,numberOfLines,style,header=false}:{children:React.ReactNode;size?:number;weight?:"400"|"500"|"600"|"700"|"800";muted?:boolean;danger?:boolean;numberOfLines?:number;style?:import("react-native").TextStyle;header?:boolean}){
  const c=useTheme();
  return <Text accessibilityRole={header?"header":undefined} numberOfLines={numberOfLines} style={[{fontSize:size,color:danger?c.danger:muted?c.muted:c.ink,fontWeight:weight,letterSpacing:size>=24?-.8:0},style]}>{children}</Text>;
}
export function Rule(){const c=useTheme();return <View style={{height:StyleSheet.hairlineWidth,backgroundColor:c.border}}/>;}
export function IconButton({label,name,onPress,disabled=false,buttonRef,active=false}:{label:string;name:IconName;onPress:()=>void;disabled?:boolean;buttonRef?:React.Ref<View>;active?:boolean}){
  const c=useTheme();return <Pressable ref={buttonRef} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled,...(active?{selected:true}:{})}} disabled={disabled} onPress={onPress} style={({pressed})=>({height:48,width:48,flexShrink:0,alignItems:"center",justifyContent:"center",opacity:disabled?.26:pressed?.6:1})}><View style={{width:38,height:38,borderRadius:radius.control,borderWidth:active?1:0,borderColor:c.ink,backgroundColor:active?c.highlight:"transparent",alignItems:"center",justifyContent:"center"}}><Icon name={name} size={22}/></View></Pressable>;
}
export function Heading({title,children,wordmark=false}:{title:string;children?:React.ReactNode;wordmark?:boolean}){
  const {width}=useWindowDimensions();
  return <View style={{flexDirection:"row",minHeight:56,alignItems:"center",justifyContent:"space-between",gap:space.sm}}><View style={{flex:1,flexDirection:"row",alignItems:"center",gap:space.sm,minWidth:0}}>{wordmark?<Wordmark size={width<350?19:24} label={"Nummivio · "+title} header/>:<Words header size={font.title} weight="600" style={{flexShrink:1}}>{title}</Words>}</View>{children}</View>;
}
export function Segment<T extends string>({options,value,onChange}:{options:readonly (readonly [T,string])[];value:T;onChange:(s:T)=>void}){
  const c=useTheme(),reduce=useReducedMotion(),[width,W]=React.useState(0),[offset]=React.useState(()=>new Animated.Value(0));
  const selected=Math.max(0,options.findIndex(x=>x[0]===value)),cell=Math.max(0,(width-6)/Math.max(1,options.length)),initialized=React.useRef(false);
  React.useLayoutEffect(()=>{if(!cell)return;const target=selected*cell;if(reduce||!initialized.current){initialized.current=true;offset.stopAnimation();offset.setValue(target);return}const anim=Animated.spring(offset,{toValue:target,stiffness:450,damping:35,mass:.8,overshootClamping:true,restDisplacementThreshold:.002,restSpeedThreshold:.02,useNativeDriver:Platform.OS!=="web",isInteraction:false});anim.start();return()=>anim.stop()},[cell,selected,reduce,offset]);
  return <View accessibilityRole="tablist" onLayout={e=>W(e.nativeEvent.layout.width)} style={{flexDirection:"row",backgroundColor:c.surface,padding:3,borderRadius:radius.full,position:"relative"}}>
    {cell>0&&<Animated.View pointerEvents="none" style={{position:"absolute",top:3,bottom:3,left:3,width:cell,borderRadius:radius.full,backgroundColor:c.highlight,transform:[{translateX:offset}]}}/>}
    {options.map(([key,label])=><Pressable key={key} accessibilityRole="tab" accessibilityState={{selected:value===key}} onPress={()=>onChange(key)} style={({pressed})=>({flex:1,minHeight:48,alignItems:"center",justifyContent:"center",borderRadius:radius.full,borderWidth:value===key?1:0,borderColor:c.ink,backgroundColor:!cell&&value===key?c.highlight:"transparent",opacity:pressed?.7:1,paddingHorizontal:2})}><Words size={font.label} muted={value!==key} weight={value===key?"600":"400"}>{label}</Words></Pressable>)}
  </View>;
}
export function ActionRow({label,caption,icon,onPress,endIcon="next",selected,expanded,indent=false,disabled=false,danger=false}:{label:string;expanded?:boolean;caption?:string;icon?:IconName;onPress:()=>void;endIcon?:IconName|null;selected?:boolean;indent?:boolean;disabled?:boolean;danger?:boolean}){
  const c=useTheme(),selectable=selected!==undefined;
  return <Pressable accessibilityRole="button" accessibilityLabel={[label,caption].filter(Boolean).join(", ")} accessibilityState={{selected,disabled,expanded}} disabled={disabled} onPress={onPress} style={({pressed})=>({flexDirection:"row",alignItems:"center",minHeight:50,paddingVertical:9,paddingLeft:(indent?16:0)+(selectable?12:0),paddingRight:selectable?12:4,gap:space.md,opacity:disabled?.48:pressed?.64:1,backgroundColor:selected?c.highlight:"transparent",borderWidth:selected?1:0,borderColor:c.ink,borderRadius:selectable?10:0})}>
    {icon&&<Icon name={icon} size={21} color={danger?c.danger:c.ink}/>}<View style={{flex:1,minWidth:0,gap:space.xxs}}><Words size={font.body} weight={selected?"600":"500"} danger={danger}>{label}</Words>{!!caption&&<Words size={font.small} muted={!selected}>{caption}</Words>}</View>{endIcon&&(endIcon!=="check"||!selectable)&&<Icon name={endIcon} size={18} color={c.muted}/>}
  </Pressable>;
}
export function SearchBox({value,onChange,placeholder,autoFocus=false,showIcon=true}:{value:string;onChange:(s:string)=>void;placeholder:string;autoFocus?:boolean;showIcon?:boolean}){
  const c=useTheme();
  return <View style={{flexDirection:"row",alignItems:"center",gap:showIcon?8:0,paddingLeft:12,backgroundColor:c.surface,borderRadius:radius.small,minHeight:48,minWidth:0,overflow:"hidden"}}>
    {showIcon&&<View style={{width:20,flexShrink:0,alignItems:"center"}}><Icon name="search" size={19} color={c.muted}/></View>}
    <AppInput accessibilityLabel={placeholder} autoFocus={autoFocus} autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={c.muted} style={{flex:1,flexBasis:0,minWidth:0,color:c.ink,fontSize:font.body,minHeight:46,paddingVertical:6}}/>
    {!!value&&<IconButton name="close" label="Xóa từ khóa" onPress={()=>onChange("")}/>}
  </View>;
}
export function Sheet({title,onClose,children,footer,scroll=true}:{title:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode;scroll?:boolean}){
  const c=useTheme(),desktop=useDesktop();const content:ViewStyle={paddingHorizontal:20,paddingBottom:16,gap:space.md};
  const frame=(page:React.ReactNode)=>desktop?<View style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,.38)",padding:24}}><Pressable testID="backdrop" accessibilityRole="button" accessibilityLabel="Đóng hộp thoại" onPress={onClose} style={StyleSheet.absoluteFillObject}/><MotionSurface kind="panel" style={{width:"100%",maxWidth:560,height:"90%",maxHeight:720,borderRadius:radius.group,overflow:"hidden"}}>{page}</MotionSurface></View>:page;
  return <ModalLayer transparent={desktop} close={onClose} body={frame(<SafeAreaView style={{flex:1,backgroundColor:c.bg}}><KeyboardAvoidingView style={contentFrame} behavior={Platform.OS==="ios"?"padding":undefined}>
    <View style={{paddingLeft:20,paddingRight:10,paddingTop:5}}><Heading title={title}><IconButton label="Đóng" name="close" onPress={onClose}/></Heading></View>
    {scroll?<ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={content}>{children}</ScrollView>:<View style={[content,{flex:1}]}>{children}</View>}
    {!!footer&&<View style={{paddingHorizontal:20,paddingBottom:desktop?18:10,paddingTop:6,backgroundColor:c.bg}}>{footer}</View>}
  </KeyboardAvoidingView></SafeAreaView>)}/>;
}
export function Confirm({title,detail,confirm,action,cancel,danger=false,cancelLabel="Hủy"}:{title:string;detail:string;confirm:string;action:()=>void;cancel:()=>void;danger?:boolean;cancelLabel?:string}){
  const c=useTheme();return <Popup title={title} onClose={cancel}><Words muted>{detail}</Words><View style={{flexDirection:"row",justifyContent:"flex-end",flexWrap:"wrap",gap:space.sm}}><Pressable accessibilityRole="button" onPress={cancel} style={{minHeight:48,paddingHorizontal:10,justifyContent:"center"}}><Words weight="600">{cancelLabel}</Words></Pressable><Pressable accessibilityRole="button" onPress={action} style={{minHeight:48,borderRadius:radius.control,backgroundColor:danger?c.danger:c.ink,paddingHorizontal:15,justifyContent:"center"}}><Text style={{fontSize:font.body,fontWeight:"700",color:c.bg}}>{confirm}</Text></Pressable></View></Popup>;
}

const Cover=React.createContext<React.ReactNode>(null);
/** Hides content without unmounting it, so an open form survives the app lock. */
function Covered({cover,children}:{cover:React.ReactNode;children:React.ReactNode}){
  const c=useTheme(),host=React.useRef<View>(null),on=!!cover;
  React.useLayoutEffect(()=>{
    if(on)Keyboard.dismiss();
    if(Platform.OS==="web"&&host.current)(host.current as unknown as HTMLElement).inert=on;
  },[on]);
  return <><View ref={host} pointerEvents={on?"none":"auto"} aria-hidden={on} accessibilityElementsHidden={on} importantForAccessibility={on?"no-hide-descendants":"auto"} style={{flex:1}}>{children}</View>
    {on&&<View accessibilityViewIsModal style={[StyleSheet.absoluteFillObject,{backgroundColor:c.bg,zIndex:100,elevation:100}]}>{cover}</View>}</>;
}
/** A native modal is drawn above everything in the root view, so each open modal draws the cover too. */
export function PrivacyShield({cover,children}:{cover:React.ReactNode;children:React.ReactNode}){
  return <Cover.Provider value={cover}><CoveredProvider value={!!cover}><View style={{flex:1}}><Covered cover={cover}>{children}</Covered></View></CoveredProvider></Cover.Provider>;
}

type Layer={id:string;body:React.ReactNode;close:()=>void;transparent:boolean;closing?:boolean};
type ModalStack={put:(layer:Layer)=>void;remove:(id:string)=>void};
const Stack=React.createContext<ModalStack|null>(null);
function LayerPortal({stack,body,close,transparent}:{stack:ModalStack;body:React.ReactNode;close:()=>void;transparent:boolean}){
  const id=React.useId();
  React.useLayoutEffect(()=>{stack.put({id,body,close,transparent});},[id,stack,body,close,transparent]);
  React.useLayoutEffect(()=>()=>stack.remove(id),[id,stack]);
  return null;
}
/** The lower layer stays mounted; opaque screens hide it, transparent popups retain the backdrop. */
function LayerSurface({children,active,base=false,transparent=false,ready=true,closing=false,onExited}:{children:React.ReactNode;active:boolean;base?:boolean;transparent?:boolean;ready?:boolean;closing?:boolean;onExited?:()=>void}){
  const host=React.useRef<View>(null);
  React.useLayoutEffect(()=>{
    if(Platform.OS!=="web"||!host.current)return;
    const el=host.current as unknown as HTMLElement;
    if(!active&&el.contains?.(document.activeElement)){(document.activeElement as HTMLElement|null)?.blur?.();}
    el.inert=!active;
  },[active]);
  return <View ref={host} aria-hidden={!active} accessibilityElementsHidden={!active} importantForAccessibility={active?"auto":"no-hide-descendants"} accessibilityViewIsModal={active} pointerEvents={active?"auto":"none"} style={[base?{flex:1}:StyleSheet.absoluteFillObject,{display:"flex"}]}>{base?children:<MotionSurface kind={transparent?"popup":"modalPage"} present={!closing} interactive={active} ready={ready} onExited={onExited} style={{flex:1}}>{children}</MotionSurface>}</View>;
}
/** Nested sheets replace the visible layer in the existing native modal; one back stack, no modal stacking. */
function ModalRoot({body,close,transparent=false}:{body:React.ReactNode;close:()=>void;transparent?:boolean}){
  const reduce=useReducedMotion(),[layers,L]=React.useState<Layer[]>([]),[ready,R]=React.useState(Platform.OS==="web");
  const animation=React.useRef<"none"|"slide"|"fade">(reduce?"none":transparent?"fade":"slide").current;
  const stack=React.useMemo<ModalStack>(()=>({
    put:layer=>L(xs=>{const index=xs.findIndex(x=>x.id===layer.id);if(index<0)return [...xs,layer];const updated=xs.slice();updated[index]=layer;return updated;}),
    remove:id=>L(xs=>xs.map(x=>x.id===id?{...x,closing:true}:x)),
  }),[]);
  const top=layers.filter(x=>!x.closing).at(-1);
  const cover=React.useContext(Cover),back=()=>{if(!cover)(top?.close||close)();};
  // On web, Escape and the browser's Back both arrive through the back handler.
  const latestBack=React.useRef(back);latestBack.current=back;
  React.useEffect(()=>{if(Platform.OS!=="web")return;const h=BackHandler.addEventListener("hardwareBackPress",()=>{latestBack.current();return true;},{modal:true});return()=>h.remove();},[]);
  return <Modal visible transparent={transparent} animationType={animation} onShow={()=>R(true)} presentationStyle={transparent?"overFullScreen":"fullScreen"} onRequestClose={Platform.OS==="web"?undefined:back}>
    <Stack.Provider value={stack}>
      <KeyboardAvoidingView behavior={Platform.OS==="android"?"height":undefined} style={{flex:1}} accessibilityViewIsModal>
        <Covered cover={cover}>
        <LayerSurface base active={!top}>{body}</LayerSurface>
        {layers.map((layer,i)=><LayerSurface key={layer.id} active={top?.id===layer.id} transparent={layer.transparent} ready={ready} closing={layer.closing} onExited={()=>L(xs=>xs.filter(x=>x.id!==layer.id||!x.closing))}>{layer.body}</LayerSurface>)}
        </Covered>
      </KeyboardAvoidingView>
    </Stack.Provider>
  </Modal>;
}
export function ModalLayer({body,close,transparent=false}:{body:React.ReactNode;close:()=>void;transparent?:boolean}){
  const stack=React.useContext(Stack);
  const present=useIsMountedLayer();
  return stack?<LayerPortal stack={stack} body={body} close={close} transparent={transparent}/>:present?<ModalRoot body={body} close={close} transparent={transparent}/>:null;
}
export function Popup({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
  const c=useTheme();return <ModalLayer transparent close={onClose} body={<KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:"center",alignItems:"center",backgroundColor:"rgba(0,0,0,.38)",padding:20}}><Pressable testID="backdrop" accessibilityRole="button" accessibilityLabel="Đóng hộp thoại" onPress={onClose} style={StyleSheet.absoluteFillObject}/><MotionSurface kind="panel" style={{width:"100%",maxWidth:420,maxHeight:"94%",backgroundColor:c.bg,borderRadius:radius.group,padding:18,gap:space.md}}><Words size={font.sheet} header weight="700">{title}</Words><ScrollView keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{gap:space.md}}>{children}</ScrollView></MotionSurface></KeyboardAvoidingView>}/>;
}
/** Compact bottom-aligned amount sheet, shared in native and web modal stack. */
export function BottomSheet({title,onClose,children,footer,scroll=true,large=false}:{title:string;onClose:()=>void;children:React.ReactNode;footer?:React.ReactNode;scroll?:boolean;large?:boolean}){
  const c=useTheme(),desktop=useDesktop();
  return <ModalLayer transparent close={onClose} body={<KeyboardAvoidingView behavior={Platform.OS==="ios"?"padding":undefined} style={{flex:1,justifyContent:desktop?"center":"flex-end",backgroundColor:"rgba(0,0,0,.38)"}}>
    <Pressable testID="backdrop" accessibilityRole="button" accessibilityLabel="Đóng bảng nhập" onPress={onClose} style={StyleSheet.absoluteFillObject}/>
    <MotionSurface kind={desktop?"panel":"bottom"} style={{width:"100%",maxWidth:desktop?460:contentWidth,alignSelf:"center",maxHeight:"94%",flexShrink:1,...(large?{height:"78%"}:{})}}><SafeAreaView edges={["bottom"]} style={{backgroundColor:c.bg,borderTopLeftRadius:radius.group,borderTopRightRadius:radius.group,...(desktop?{borderRadius:radius.group}:{}),maxHeight:"100%",flexShrink:1,...(large?{flex:1}:{}),paddingTop:5,paddingHorizontal:14,paddingBottom:desktop?16:8}}>
      <View style={{flexDirection:"row",alignItems:"center",gap:space.sm,paddingHorizontal:4,minHeight:48}}><Words size={font.sheet} weight="700" header style={{flex:1}}>{title}</Words><IconButton name="close" label="Đóng" onPress={onClose}/></View>
      {scroll?<ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" bounces={false} style={{flexShrink:1,flexGrow:0,minHeight:0}} contentContainerStyle={{gap:space.sm,paddingBottom:2}}>{children}</ScrollView>:<View style={{flex:1,minHeight:0,gap:space.sm}}>{children}</View>}{footer&&<View style={{paddingTop:8}}>{footer}</View>}
    </SafeAreaView></MotionSurface>
  </KeyboardAvoidingView>}/>;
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
