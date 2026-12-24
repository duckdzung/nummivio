import React, { useState, useEffect } from "react";
import {
  View,
  Pressable,
  Text,
  StatusBar,
  ActivityIndicator,
  Alert,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { ApiClient, Session } from "./src/api";
import { Auth, Core } from "./src/screens/Core";
import {
  BudgetScreen,
  ReportsScreen,
  SettingsScreen,
} from "./src/screens/Features";
import { AppLock } from "./src/AppLock";
import { useTheme } from "./src/theme";
type Tab = "home" | "wallets" | "form" | "budget" | "reports" | "settings";
const tabs: [Tab, string, string][] = [
  ["home", "⌂", "Tổng quan"],
  ["wallets", "▱", "Ví"],
  ["form", "＋", "Thêm"],
  ["budget", "◎", "Ngân sách"],
  ["reports", "▥", "Báo cáo"],
];
export default function App() {
  const c = useTheme();
  const [api] = useState(() => new ApiClient()),
    [s, S] = useState<Session | null>(null),
    [boot, B] = useState(true),
    [tab, T] = useState<Tab>("home"),
    [seq, F] = useState(0);
  useEffect(() => {
    api.onAuth = (x) => {
      S(x);
      if (!x) T("home");
    };
    api
      .boot()
      .catch(() =>
        Alert.alert("Không thể khôi phục phiên", "Vui lòng đăng nhập lại."),
      )
      .finally(() => B(false));
    return () => {
      api.onAuth = () => {};
    };
  }, [api]);
  const p = {
    api,
    onLogout: () => {
      void api
        .logout()
        .catch(() => Alert.alert("Đăng xuất", "Đã xóa phiên trên thiết bị."));
    },
  };
  return (
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
        <StatusBar
          barStyle={c.bg === "#FFFFFF" ? "dark-content" : "light-content"}
        />
        {boot ? (
          <ActivityIndicator />
        ) : !s ? (
          <Auth api={api} />
        ) : (
          <AppLock
            key={s.user.id}
            id={s.user.id}
            settings={tab === "settings"}
            logout={p.onLogout}
          >
            <View style={{ flex: 1 }}>
              {tab === "budget" ? (
                <BudgetScreen {...p} />
              ) : tab === "reports" ? (
                <ReportsScreen {...p} />
              ) : tab === "settings" ? (
                <SettingsScreen {...p} />
              ) : (
                <Core
                  key={tab + seq}
                  api={api}
                  start={tab}
                  onExitForm={() => T("home")}
                  goSettings={() => T("settings")}
                />
              )}
            </View>
            <View
              style={{
                flexDirection: "row",
                borderTopWidth: 1,
                borderColor: c.border,
                paddingVertical: 5,
              }}
            >
              {tabs.map(([k, g, n]) => (
                <Pressable
                  key={k}
                  onPress={() => {
                    T(k);
                    F((x) => x + 1);
                  }}
                  accessibilityRole={k === "form" ? "button" : "tab"}
                  accessibilityLabel={n}
                  accessibilityState={{ selected: k === tab && k !== "form" }}
                  style={{
                    flex: 1,
                    minHeight: 49,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Text
                    style={{
                      fontSize: k === "form" ? 23 : 20,
                      color: k === "form" ? c.bg : c.ink,
                      backgroundColor: k === "form" ? c.ink : c.bg,
                      textAlign: "center",
                      width: 32,
                      borderRadius: 16,
                      overflow: "hidden",
                    }}
                  >
                    {g}
                  </Text>
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: tab === k ? "700" : "400",
                      color: c.ink,
                    }}
                  >
                    {n}
                  </Text>
                </Pressable>
              ))}
            </View>
          </AppLock>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
