import {space} from "./theme";
import React from "react";
import {View} from "react-native";
import {StateArt} from "./brand";
import {Btn} from "./components";

/** Recovers from a rendering error. It never logs: props and state hold financial data. */
export class ErrorBoundary extends React.Component<{children:React.ReactNode;onLogout:()=>void},{failed:boolean}>{
  state={failed:false};
  static getDerivedStateFromError(){return {failed:true};}
  render(){
    if(!this.state.failed)return this.props.children;
    return <View accessibilityRole="alert" style={{flex:1,justifyContent:"center",alignItems:"center",gap:space.md,padding:20}}>
      <StateArt name="error" title="Sổ gặp lỗi khi hiển thị" description="Giao dịch đã lưu không bị ảnh hưởng. Mở lại sổ để tiếp tục."/>
      <Btn primary title="Mở lại sổ" onPress={()=>this.setState({failed:false})}/>
      <Btn title="Đăng xuất" onPress={this.props.onLogout}/>
    </View>;
  }
}
