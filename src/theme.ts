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

/**
 * D3 Motion Pro — Light Palette
 * Neutral zero-slop surfaces (--bg-app: #F7F7F5, --bg-tray: #EEEEEA, --bg-card: #FFFFFF)
 * Single Hero Accent: Royal Signal Blue (#2563EB)
 */
export const LightPalette: ThemePalette = {
  bg: '#F7F7F5',
  surfaceMuted: '#EEEEEA',
  card: '#FFFFFF',
  cardElevated: '#FAFAFA',
  cardDone: '#F4F7FE',
  dockBg: '#FFFFFF',

  border: '#E5E5E0',
  borderStrong: '#D4D4CE',

  textPrimary: '#111113',
  textSecondary: '#3F3F46',
  textMuted: '#71717A',
  textSubtle: '#A1A1AA',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  accent: '#2563EB',
  accentBright: '#3B82F6',
  accentSoft: 'rgba(37, 99, 235, 0.10)',
  purple: '#6D28D9',
  purpleSoft: 'rgba(109, 40, 217, 0.09)',
  amber: '#D97706',
  amberSoft: 'rgba(217, 119, 6, 0.10)',
  rose: '#DC2626',
  dangerSoft: 'rgba(220, 38, 38, 0.09)',
  sky: '#0284C7',
  skySoft: 'rgba(2, 132, 199, 0.10)',
  mint: '#059669',
  mintSoft: 'rgba(5, 150, 105, 0.10)',
  peachSoft: 'rgba(217, 119, 6, 0.09)',
  lavenderSoft: 'rgba(109, 40, 217, 0.09)',
  butterSoft: 'rgba(217, 119, 6, 0.10)',
  overlay: 'rgba(9, 9, 11, 0.52)',
};

/**
 * D3 Motion Pro — Dark Palette
 * Pure neutral surfaces with zero blue tint on cards:
 * --bg-app: #09090B, --bg-window: #0F0F12, --bg-card: #141417, --bg-elevated: #1C1C20
 * Single Hero Accent: Royal Signal Blue (#3B82F6)
 */
export const DarkPalette: ThemePalette = {
  bg: '#09090B',
  surfaceMuted: '#0F0F12',
  card: '#141417',
  cardElevated: '#1C1C20',
  cardDone: '#18181C',
  dockBg: '#0F0F12',

  border: '#222227',
  borderStrong: '#32323A',

  textPrimary: '#FAFAFA',
  textSecondary: '#D4D4D8',
  textMuted: '#8E8E98',
  textSubtle: '#5E5E68',
  textOnAccent: '#FFFFFF',
  white: '#FFFFFF',

  accent: '#3B82F6',
  accentBright: '#60A5FA',
  accentSoft: 'rgba(59, 130, 246, 0.16)',
  purple: '#A78BFA',
  purpleSoft: 'rgba(167, 139, 250, 0.14)',
  amber: '#F59E0B',
  amberSoft: 'rgba(245, 158, 11, 0.14)',
  rose: '#F87171',
  dangerSoft: 'rgba(248, 113, 113, 0.14)',
  sky: '#38BDF8',
  skySoft: 'rgba(56, 189, 248, 0.14)',
  mint: '#10B981',
  mintSoft: 'rgba(16, 185, 129, 0.14)',
  peachSoft: 'rgba(245, 158, 11, 0.12)',
  lavenderSoft: 'rgba(167, 139, 250, 0.12)',
  butterSoft: 'rgba(245, 158, 11, 0.12)',
  overlay: 'rgba(0, 0, 0, 0.72)',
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

export const Colors: ThemePalette = LightPalette;

/**
 * Curated habit palette anchored by Royal Signal Blue and disciplined neutrals/semantics.
 */
export const HabitColors = [
  '#2563EB', // royal signal blue
  '#059669', // emerald
  '#D97706', // amber
  '#7C3AED', // violet
  '#0284C7', // cerulean
  '#E11D48', // crimson
] as const;

/**
 * Concentric Radius Rule: innerRadius = max(4, outerRadius - padding)
 */
export function concentricRadius(outerRadius: number, padding: number): number {
  return Math.max(4, outerRadius - padding);
}

export const Radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  dock: 28,
  pill: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const Typography = {
  tabularNums: {
    fontVariant: ['tabular-nums'] as ('tabular-nums')[],
  },
  display: {
    letterSpacing: -0.7,
    fontWeight: '700' as const,
  },
  heading: {
    letterSpacing: -0.4,
    fontWeight: '700' as const,
  },
  kicker: {
    fontSize: 10.5,
    fontWeight: '700' as const,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  },
} as const;

export const Shadows = {
  card: {
    shadowColor: '#09090B',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 12,
    elevation: 2,
  },
  dock: {
    shadowColor: '#09090B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.14,
    shadowRadius: 24,
    elevation: 12,
  },
  soft: {
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 4,
  },
} as const;
