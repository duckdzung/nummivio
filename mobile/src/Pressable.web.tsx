import React from "react";
import {Pressable as Base,type PressableProps,type View} from "react-native";
/** react-native-web ignores accessibilityState, so it is written out as ARIA here. */
export const Pressable=React.forwardRef<View,PressableProps>(function Pressable({accessibilityState:state,...props},ref){
  const tab=props.accessibilityRole==="tab";
  const aria={
    "aria-selected":tab?!!state?.selected:undefined,
    "aria-pressed":tab?undefined:state?.selected,
    "aria-checked":state?.checked,"aria-expanded":state?.expanded,"aria-busy":state?.busy,
    "aria-disabled":state?.disabled||props.disabled||undefined,
    ...(props.focusable===false?{tabIndex:-1,"aria-hidden":true}:{}),
  };
  return <Base {...props} {...aria as object} ref={ref}/>;
});
