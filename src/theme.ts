export const Colors = {
  // Layered obsidian-slate surfaces
  bg: '#090E1A',
  surfaceMuted: '#0F1629',
  card: '#111827',
  cardElevated: '#1A2235',
  cardDone: '#111827',

  // Borders
  border: '#1F2A44',
  borderStrong: '#2D3B5E',

  // Text hierarchy
  textPrimary: '#F8FAFC',
  textSecondary: '#CBD5E1',
  textMuted: '#94A3B8',
  textSubtle: '#64748B',
  white: '#FFFFFF',

  // Brand & semantic accents
  accent: '#10B981',       // emerald
  accentBright: '#34D399', // light emerald
  accentSoft: 'rgba(16, 185, 129, 0.14)',
  purple: '#818CF8',       // indigo
  amber: '#F59E0B',        // amber / fire
  rose: '#FB7185',         // rose / danger
  dangerSoft: 'rgba(251, 113, 133, 0.14)',
  sky: '#38BDF8',          // sky blue
  overlay: 'rgba(5, 9, 20, 0.86)',
} as const;

export const HabitColors = [
  '#34D399', // emerald
  '#818CF8', // indigo
  '#F59E0B', // amber
  '#FB7185', // rose
  '#38BDF8', // sky
  '#A78BFA', // violet
] as const;

export const Radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;
