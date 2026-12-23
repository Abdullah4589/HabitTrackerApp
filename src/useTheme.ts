import { useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { useStore } from './store';
import {
  getThemeColors,
  ResolvedThemeMode,
  resolveThemeMode,
  ThemeMode,
  ThemePalette,
} from './theme';

export function useTheme(): {
  mode: ThemeMode;
  resolvedMode: ResolvedThemeMode;
  isDark: boolean;
  colors: ThemePalette;
  setThemeMode: (mode: ThemeMode) => void;
  toggleThemeMode: () => void;
} {
  const mode = useStore(s => s.themeMode);
  const setThemeMode = useStore(s => s.setThemeMode);
  const toggleThemeMode = useStore(s => s.toggleThemeMode);
  const systemScheme = useColorScheme();

  const resolvedMode = useMemo(
    () => resolveThemeMode(mode, systemScheme),
    [mode, systemScheme],
  );
  const colors = useMemo(
    () => getThemeColors(mode, systemScheme),
    [mode, systemScheme],
  );

  return {
    mode,
    resolvedMode,
    isDark: resolvedMode === 'dark',
    colors,
    setThemeMode,
    toggleThemeMode,
  };
}
