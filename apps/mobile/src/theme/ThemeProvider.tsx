import React, { createContext, useContext } from 'react';
import { useColorScheme } from 'react-native';
import { useSessionStore } from '../state/session-store';
import { darkColors, lightColors, type ColorTokens } from './tokens';

const ThemeContext = createContext<{ readonly colors: ColorTokens; readonly isDark: boolean }>({
  colors: lightColors,
  isDark: false,
});

export function ThemeProvider({ children }: { readonly children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const themeMode = useSessionStore((s) => s.themeMode);
  const isDark = themeMode === 'dark' || (themeMode === 'system' && systemScheme === 'dark');
  const colors = isDark ? darkColors : lightColors;
  return <ThemeContext.Provider value={{ colors, isDark }}>{children}</ThemeContext.Provider>;
}

export function useThemeColors(): ColorTokens {
  return useContext(ThemeContext).colors;
}

export function useIsDarkMode(): boolean {
  return useContext(ThemeContext).isDark;
}
