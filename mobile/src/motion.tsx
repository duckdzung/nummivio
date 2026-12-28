import {radius} from "./theme";
import React,{createContext,useContext,useEffect,useLayoutEffect,useMemo,useRef,useState} from "react";
import {AccessibilityInfo,Animated,Easing,Platform,StyleSheet,View,type StyleProp,type ViewStyle} from "react-native";

// Exact numeric motion tokens recovered from the user's Nummivio v0.1.11
// Hermes module 720. The TypeScript below is a reconstruction, not original source.
export const motionTokens={
 screen:{x:42,y:0,opacity:0,scale:1,enter:240,exit:175,stiffness:390,damping:34},
 editor:{x:0,y:76,opacity:0,scale:1,enter:270,exit:190,stiffness:350,damping:32},
 sheet:{x:0,y:64,opacity:0,scale:1,enter:260,exit:180,stiffness:360,damping:32},
 modalPage:{x:58,y:0,opacity:1,scale:1,enter:230,exit:175,stiffness:430,damping:35},
 menu:{x:0,y:5,opacity:0,scale:.98,enter:170,exit:120,stiffness:540,damping:40},
 popup:{x:0,y:0,opacity:0,scale:1,enter:190,exit:135,stiffness:480,damping:40},
 panel:{x:0,y:10,opacity:1,scale:.94,enter:220,exit:150,stiffness:440,damping:35},
 bottom:{x:0,y:78,opacity:1,scale:1,enter:260,exit:180,stiffness:360,damping:32},
 dock:{x:0,y:52,opacity:0,scale:1,enter:215,exit:155,stiffness:480,damping:40},
 toast:{x:0,y:24,opacity:0,scale:1,enter:210,exit:155,stiffness:480,damping:39},
 tab:{x:30,y:0,opacity:.05,scale:1,enter:220,exit:145,stiffness:460,damping:39},
 effect:{x:0,y:0,opacity:0,scale:1,enter:180,exit:130,stiffness:480,damping:40},
} as const;
export type MotionKind=keyof typeof motionTokens;
const nativeDriver=Platform.OS!=="web";
const Reduced=createContext(true),Present=createContext(true),Covered=createContext(false);
/** Content under the app lock stays mounted, but must not react to Back. */
export const CoveredProvider=Covered.Provider;
export function MotionProvider({children}:{children:React.ReactNode}){
 const [reduce,R]=useState(true);
 useEffect(()=>{let live=true;const update=(v:boolean)=>{if(live)R(v)};
  AccessibilityInfo.isReduceMotionEnabled?.().then(update).catch(()=>{});
  const sub=AccessibilityInfo.addEventListener?.("reduceMotionChanged",update);
  if(Platform.OS==="web"&&typeof window!=="undefined"&&window.matchMedia){const mq=window.matchMedia("(prefers-reduced-motion: reduce)");update(mq.matches);mq.addEventListener?.("change",webUpdate);function webUpdate(e:MediaQueryListEvent){update(e.matches)}return()=>{live=false;sub?.remove();mq.removeEventListener?.("change",webUpdate)}}
  return()=>{live=false;sub?.remove()}
 },[]);
 return <Reduced.Provider value={reduce}>{children}</Reduced.Provider>
}
export const useReducedMotion=()=>useContext(Reduced);
/** Whether the enclosing layer is on screen, even if the app lock covers it. */
export const useIsMountedLayer=()=>useContext(Present);
export const useIsPresent=()=>{const present=useContext(Present),covered=useContext(Covered);return present&&!covered};
/** On web, content that cannot be used must not take keyboard focus either. */
function useInert(inert:boolean){
 const ref=useRef<View>(null);
 useLayoutEffect(()=>{if(Platform.OS==="web"&&ref.current)(ref.current as unknown as HTMLElement).inert=inert},[inert]);
 return ref;
}
export function MotionSurface({children,kind,style,ready=true,present=true,onExited,direction=1,initial=true,interactive=true}:{children:React.ReactNode;kind:MotionKind;style?:StyleProp<ViewStyle>;ready?:boolean;present?:boolean;onExited?:()=>void;direction?:number;initial?:boolean;interactive?:boolean}){
 const reduce=useReducedMotion(),ancestor=useIsMountedLayer(),token=motionTokens[kind],target=present?1:0;
 const [value]=useState(()=>new Animated.Value(initial&&!reduce?0:target));
 const previous=useRef<number|null>(initial?null:target),exit=useRef(onExited),isPresent=useRef(present);
 exit.current=onExited;isPresent.current=present;
 useLayoutEffect(()=>{
  if(!ready)return;
  if(reduce){value.stopAnimation();value.setValue(target);previous.current=target;if(!present)exit.current?.();return}
  if(previous.current===target)return;
  previous.current=target;
  const spatial=!!(token.x||token.y||token.scale!==1);
  const anim=present&&spatial&&nativeDriver?Animated.spring(value,{toValue:1,stiffness:token.stiffness,damping:token.damping,mass:.85,overshootClamping:true,restDisplacementThreshold:.001,restSpeedThreshold:.01,useNativeDriver:true,isInteraction:false}):
   Animated.timing(value,{toValue:target,duration:present?token.enter:token.exit,easing:present?Easing.out(Easing.cubic):Easing.inOut(Easing.cubic),useNativeDriver:nativeDriver,isInteraction:false});
  anim.start(({finished})=>{if(finished&&!isPresent.current)exit.current?.()});
  return()=>anim.stop();
 },[value,present,ready,reduce,token,target]);
 const motion=useMemo(()=>{
  const lerp=(a:number,b:number)=>value.interpolate({inputRange:[0,1],outputRange:[a,b],extrapolate:"clamp"});
  const transform:any[]=[];if(token.x)transform.push({translateX:lerp(token.x*direction,0)});if(token.y)transform.push({translateY:lerp(token.y,0)});if(token.scale!==1)transform.push({scale:lerp(token.scale,1)});
  return {opacity:token.opacity===1?1:lerp(token.opacity,1),transform:transform.length?transform:undefined};
 },[value,token,direction]);
 const active=present&&interactive&&ancestor,host=useInert(!active);
 return <Animated.View ref={host} pointerEvents={active?"auto":"none"} accessibilityElementsHidden={!active} importantForAccessibility={active?"auto":"no-hide-descendants"} aria-hidden={!active} style={[style,motion]}><Present.Provider value={active}>{children}</Present.Provider></Animated.View>
}
export function MotionPresence({children,kind,style,instant=false,interactive=true,onExited}:{children:React.ReactNode;kind:MotionKind;style?:StyleProp<ViewStyle>;instant?:boolean;interactive?:boolean;onExited?:()=>void}){
 const show=children!==null&&children!==undefined&&children!==false;
 const last=useRef<React.ReactNode>(null),generation=useRef(0),was=useRef(false),[retained,R]=useState(show);
 if(show){last.current=children;if(!was.current)generation.current++;}
 was.current=show;
 if(show&&!retained)R(true);
 if(!show&&instant){if(retained)R(false);return null;}
 if(!show&&!retained)return null;
 return <MotionSurface key={generation.current} kind={kind} present={show} interactive={interactive} style={style} onExited={()=>{R(false);onExited?.()}}>{last.current}</MotionSurface>
}
export function useMotionProgress(active:boolean){
 const reduce=useReducedMotion(),[progress]=useState(()=>new Animated.Value(active?1:0));
 useEffect(()=>{if(reduce){progress.stopAnimation();progress.setValue(active?1:0);return}
 const a=Animated.spring(progress,{toValue:active?1:0,stiffness:570,damping:43,mass:.75,overshootClamping:true,restDisplacementThreshold:.002,restSpeedThreshold:.02,useNativeDriver:nativeDriver,isInteraction:false});a.start();return()=>a.stop()},[active,reduce,progress]);
 return progress;
}
export function MotionMark({active,color,width=12}:{active:boolean;color:string;width?:number}){const p=useMotionProgress(active);return <View pointerEvents="none" style={{width,height:3,alignItems:"center",justifyContent:"center"}}><Animated.View style={{width,height:3,borderRadius:radius.full,backgroundColor:color,opacity:p,transform:[{scaleX:p.interpolate({inputRange:[0,1],outputRange:[.2,1],extrapolate:"clamp"})}]}}/></View>}
export function MotionGlyph({active,children}:{active:boolean;children:React.ReactNode}){
 const v=useMotionProgress(active);return <Animated.View style={{transform:[{scale:v.interpolate({inputRange:[0,1],outputRange:[1,1.07],extrapolate:"clamp"})}]}}>{children}</Animated.View>
}
// Original tab pager keeps the old panel rendered behind the new panel, then
// releases it after the new panel's 180ms cubic opacity + 8dp lift.
function TabPanel({current,previous,active,onSettled,children}:{current:boolean;previous:boolean;active:boolean;onSettled:()=>void;children:React.ReactNode}){
 const reduce=useReducedMotion(),[progress]=useState(()=>new Animated.Value(1)),was=useRef(current),settle=useRef(onSettled);
 const wasCurrent=was.current;settle.current=onSettled;
 useLayoutEffect(()=>{was.current=current;
  if(!current){progress.stopAnimation();progress.setValue(1);return}
  if(reduce){progress.stopAnimation();progress.setValue(1);settle.current();return}
  if(wasCurrent)return;
  progress.stopAnimation();progress.setValue(0);
  const a=Animated.timing(progress,{toValue:1,duration:180,easing:Easing.out(Easing.cubic),useNativeDriver:nativeDriver,isInteraction:false});
  a.start(({finished})=>{if(finished)settle.current()});return()=>a.stop();
 },[current,reduce,progress]);
 return <View pointerEvents={active?"auto":"none"} aria-hidden={!active} accessibilityElementsHidden={!active} importantForAccessibility={active?"auto":"no-hide-descendants"} style={[StyleSheet.absoluteFillObject,{display:current||previous?"flex":"none",zIndex:current?2:1}]}><Animated.View style={{flex:1,opacity:current?progress:1,transform:[{translateY:current?progress.interpolate({inputRange:[0,1],outputRange:[8,0]}):0}]}}>{children}</Animated.View></View>
}
export function TabPager({pages,selected,visible,background}:{pages:readonly {key:string;body:React.ReactNode}[];selected:string;visible:boolean;background:string}){
 const reduce=useReducedMotion(),last=useRef(selected),[previous,P]=useState<string|null>(null),host=useInert(!visible);
 if(last.current!==selected){const old=last.current;last.current=selected;P(reduce?null:old)}
 return <View ref={host} pointerEvents={visible?"auto":"none"} aria-hidden={!visible} accessibilityElementsHidden={!visible} importantForAccessibility={visible?"auto":"no-hide-descendants"} style={[StyleSheet.absoluteFillObject,{backgroundColor:background,overflow:"hidden"}]}>{pages.map(p=><TabPanel key={p.key} current={selected===p.key} previous={previous===p.key} active={visible&&selected===p.key} onSettled={()=>P(x=>x===previous?null:x)}>{p.body}</TabPanel>)}</View>
}

// RouteSwitcher reconstructed from module 720. A single exiting route is kept
// visible until the same screen token completes its exit; back and forward
// use opposite directions, without mounting inactive root tabs again.
type RouteFrame={instance:number;key:string;depth:number;body:React.ReactNode;direction:number;present:boolean};
export function RouteSwitcher({routeKey,depth,children,background}:{routeKey:string;depth:number;children:React.ReactNode;background:string}){
 const sequence=useRef(0),last=useRef({key:routeKey,depth}),lastChildren=useRef(children);
 const [frames,F]=useState<RouteFrame[]>(()=>[{instance:0,key:routeKey,depth,body:children,direction:1,present:true}]);
 if(last.current.key!==routeKey){
  const direction=depth>=last.current.depth?1:-1,oldBody=lastChildren.current,instance=++sequence.current;
  last.current={key:routeKey,depth};
  F(xs=>[...xs.filter(x=>x.present).map(x=>({...x,body:oldBody,present:false,direction:-direction})),{instance,key:routeKey,depth,body:children,direction,present:true}]);
 }
 lastChildren.current=children;
 return <View style={{flex:1,backgroundColor:background,overflow:"hidden"}}>{frames.map(f=><MotionSurface key={f.instance} kind="screen" initial={f.instance!==0} present={f.present} direction={f.direction} onExited={()=>F(xs=>xs.filter(x=>x.instance!==f.instance||x.present))} style={[StyleSheet.absoluteFillObject,{backgroundColor:background,zIndex:f.present?2:1}]}>{f.present?children:f.body}</MotionSurface>)}</View>
}
