import { useColorScheme } from "react-native";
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
    muted: isDark ? "#C0C1B9" : "#60615B",
    border: isDark ? "#4F504B" : "#D5D8CC",
    line: p.line,
    accent: p.ink,
    highlight: p.accent,
    dot: p.dot,
    dark: isDark,
    positive: isDark ? "#BCD8C3" : "#3C684B",
    danger: isDark ? "#FFA99D" : "#943528",
    white: p.paper,
    palette: p,
  };
}
export const colors = fromPalette(light, false);
const darkColors = fromPalette(dark, true);
export function useTheme() {
  return useColorScheme() === "dark" ? darkColors : colors;
}
