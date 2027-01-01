import React, { createContext, useContext, useEffect, useState } from "react";
import { Platform, useColorScheme } from "react-native";
import { getItem, setItem } from "expo-secure-store";
import palettes from "../assets/brand/palettes.json";

const light = palettes.light;
const dark = palettes.dark;
function fromPalette(p: typeof light, isDark: boolean) {
  return {
    bg: p.paper,
    background: p.paper,
    surface: p.surface,
    text: p.ink,
    ink: p.ink,
    muted: isDark ? "#C8C9C1" : "#595C55",
    border: isDark ? "#4F504B" : "#D5D8CC",
    /** Edge of an input or an icon-only control: at least 3:1 on paper and surface. */
    controlBorder: isDark ? "#75776E" : "#85887B",
    line: p.line,
    accent: p.ink,
    highlight: p.accent,
    dot: p.dot,
    dark: isDark,
    action: isDark ? "#B9D9AE" : "#325D47",
    positive: isDark ? "#89DCB8" : "#176649",
    danger: isDark ? "#FFA99D" : "#943528",
    income: isDark ? "#89DCB8" : "#176649",
    expense: isDark ? "#FFB494" : "#994B31",
    transfer: isDark ? "#9AC8F2" : "#2E608D",
    warning: isDark ? "#FFCA72" : "#885800",
    /** Each is at least 3:1 on paper; neighbours alternate in lightness. */
    chart: isDark
      ? ["#8FB59A", "#8A6A2E", "#8DB6C4", "#A0606F", "#B9B1DB", "#6F8560", "#D9B49C", "#4A8577"]
      : ["#3C5743", "#A38040", "#33596A", "#A8707F", "#5A5380", "#7C8F6A", "#8A5438", "#4F9183"],
    white: p.paper,
    palette: p,
  };
}
/** Text sizes. Icons keep their own optical sizes. */
export const font = { caption: 11, small: 13, label: 14, body: 16, section: 18, sheet: 20, title: 24, total: 36, amount: 52 } as const;
export const space = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24 } as const;
export const radius = { small: 8, control: 12, group: 16, full: 999 } as const;
/** Phone layout stays readable on tablets and foldables: content is centred at this width. */
export const contentWidth = 640;
export const contentFrame = { flex: 1, width: "100%", maxWidth: contentWidth, alignSelf: "center" } as const;
export const colors = fromPalette(light, false);
const darkColors = fromPalette(dark, true);

type ThemePreference = "system" | "light" | "dark";
const themeKey = "nummivio.theme";
const ThemeContext = createContext<{
  palette: typeof colors;
  preference: ThemePreference;
  chooseTheme: (value: string) => boolean;
} | null>(null);

function isThemePreference(value: unknown): value is ThemePreference {
  return value === "system" || value === "light" || value === "dark";
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [preference, setPreference] = useState<ThemePreference>(() => {
    try {
      const stored = Platform.OS === "web" ? window.localStorage.getItem(themeKey) : getItem(themeKey);
      if (isThemePreference(stored)) return stored;
    } catch {
      // Storage may be unavailable. Use the system appearance for this launch.
    }
    return "system";
  });
  const palette = (preference === "system" ? system : preference) === "dark" ? darkColors : colors;

  useEffect(() => {
    if (Platform.OS !== "web") return;
    const root = document.documentElement.style;
    root.colorScheme = palette.dark ? "dark" : "light";
    root.setProperty("--paper", palette.bg);
    root.setProperty("--ink", palette.ink);
  }, [palette]);

  function chooseTheme(value: string) {
    if (!isThemePreference(value)) return false;
    if (value === preference) return true;
    try {
      if (Platform.OS === "web") window.localStorage.setItem(themeKey, value);
      else setItem(themeKey, value);
    } catch {
      return false;
    }
    setPreference(value);
    return true;
  }

  return <ThemeContext.Provider value={{ palette, preference, chooseTheme }}>{children}</ThemeContext.Provider>;
}

export function useThemePreference() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error("ThemeProvider is required");
  return theme;
}

export function useTheme() {
  return useThemePreference().palette;
}
