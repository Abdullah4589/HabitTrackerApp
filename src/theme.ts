export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedThemeMode = 'light' | 'dark';

export interface ThemePalette {
  bg: string;
  surfaceMuted: string;
  card: string;
  cardElevated: string;
  cardDone: string;
  dockBg: string;

  border: string;
  borderStrong: string;

  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  textSubtle: string;
  textOnAccent: string;
  white: string;

  accent: string;
  accentBright: string;
  accentSoft: string;
  purple: string;
  purpleSoft: string;
  amber: string;
  amberSoft: string;
  rose: string;
  dangerSoft: string;
  sky: string;
  skySoft: string;
  mint: string;
  mintSoft: string;
  peachSoft: string;
  lavenderSoft: string;
  butterSoft: string;
  overlay: string;
}

export const LightPalette: ThemePalette = {
  // Warm paper canvas & crisp white surfaces (Atoms / Things style)
  bg: '#F7F5F0',
  surfaceMuted: '#EFECE6',
  card: '#FFFFFF',
  cardElevated: '#FCFBF9',
  cardDone: '#F2F7F4',
  dockBg: '#FFFFFF',

  // Hairline warm stone borders
  border: '#E6E2DA',
  borderStrong: '#D2CCC0',

  // Grounded ink typography hierarchy
  textPrimary: '#1C1917',
  textSecondary: '#44403C',
  textMuted: '#78716C',
  textSubtle: '#A8A29E',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  // Botanical Forest Green & muted natural semantic accents
  accent: '#1F6F54',
  accentBright: '#2A8A6A',
  accentSoft: 'rgba(31, 111, 84, 0.10)',
  purple: '#5E5CE6',
  purpleSoft: 'rgba(94, 92, 230, 0.10)',
  amber: '#C47A19',
  amberSoft: 'rgba(196, 122, 25, 0.11)',
  rose: '#C94A4A',
  dangerSoft: 'rgba(201, 74, 74, 0.10)',
  sky: '#2E74B5',
  skySoft: 'rgba(46, 116, 181, 0.10)',
  mint: '#2A8564',
  mintSoft: 'rgba(42, 133, 100, 0.11)',
  peachSoft: 'rgba(200, 109, 68, 0.10)',
  lavenderSoft: 'rgba(94, 92, 230, 0.10)',
  butterSoft: 'rgba(196, 122, 25, 0.10)',
  overlay: 'rgba(28, 25, 23, 0.45)',
};

export const DarkPalette: ThemePalette = {
  // Refined warm charcoal surfaces (no pitch black, no neon)
  bg: '#141311',
  surfaceMuted: '#22201D',
  card: '#1C1B18',
  cardElevated: '#262420',
  cardDone: '#18241E',
  dockBg: '#1C1B18',

  // Subtle warm charcoal borders
  border: '#2D2B27',
  borderStrong: '#3F3C36',

  // Soft off-white typography hierarchy
  textPrimary: '#F4F2ED',
  textSecondary: '#D6D3CD',
  textMuted: '#9A958C',
  textSubtle: '#6E6960',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  // Calm sage-emerald & warm desaturated accents
  accent: '#3A9D7A',
  accentBright: '#4BB58E',
  accentSoft: 'rgba(58, 157, 122, 0.16)',
  purple: '#8E8CEB',
  purpleSoft: 'rgba(142, 140, 235, 0.15)',
  amber: '#E09F3E',
  amberSoft: 'rgba(224, 159, 62, 0.15)',
  rose: '#E06C6C',
  dangerSoft: 'rgba(224, 108, 108, 0.15)',
  sky: '#5DA3D9',
  skySoft: 'rgba(93, 163, 217, 0.15)',
  mint: '#4BB58E',
  mintSoft: 'rgba(75, 181, 142, 0.15)',
  peachSoft: 'rgba(216, 127, 88, 0.14)',
  lavenderSoft: 'rgba(142, 140, 235, 0.14)',
  butterSoft: 'rgba(224, 159, 62, 0.14)',
  overlay: 'rgba(0, 0, 0, 0.68)',
};

export function resolveThemeMode(
  mode: ThemeMode,
  systemScheme?: 'light' | 'dark' | null,
): ResolvedThemeMode {
  if (mode === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }
  return mode;
}

export function getThemeColors(
  mode: ThemeMode,
  systemScheme?: 'light' | 'dark' | null,
): ThemePalette {
  return resolveThemeMode(mode, systemScheme) === 'dark' ? DarkPalette : LightPalette;
}

// Default export for static contexts (Warm Minimal Light)
export const Colors: ThemePalette = LightPalette;

export const HabitColors = [
  '#1F6F54', // forest green
  '#C86D44', // warm terracotta
  '#2E74B5', // denim blue
  '#C47A19', // warm ochre
  '#6E5CA8', // muted plum
  '#B85368', // dusty rose
] as const;

export const Radii = {
  xs: 6,
  sm: 10,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const Shadows = {
  card: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  dock: {
    shadowColor: '#1C1917',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.06,
    shadowRadius: 12,
    elevation: 8,
  },
  soft: {
    shadowColor: '#1F6F54',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 3,
  },
} as const;
