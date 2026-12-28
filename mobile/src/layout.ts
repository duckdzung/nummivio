import {createContext,useContext} from "react";
import {Platform,useWindowDimensions} from "react-native";
export const sidebarWidth=232,panelWidth=440,pageWidth=760;
const desktopFrom=900,splitFrom=1120;
/** Browser windows wide enough for a sidebar. Phones, tablets and native apps keep the phone layout. */
export function useDesktop(){const {width}=useWindowDimensions();return Platform.OS==="web"&&width>=desktopFrom;}
/** Whether the entry panel fits beside the page instead of covering part of it. */
export function useSplit(){const {width}=useWindowDimensions();return Platform.OS==="web"&&width>=splitFrom;}
const Gutter=createContext(20);
export const GutterProvider=Gutter.Provider;
/** Side padding of a page. It grows on desktop, so the whole width still scrolls. */
export const useGutter=()=>useContext(Gutter);
export const gutterFor=(width:number)=>Math.max(20,Math.floor((width-pageWidth)/2));
