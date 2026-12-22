export const Colors = {
  // Warm playful wellness canvas & surfaces
  bg: '#FFF8F1',
  surfaceMuted: '#F5EDE4',
  card: '#FFFFFF',
  cardElevated: '#FFF4E8',
  cardDone: '#F0FDF4',

  // Soft pastel borders
  border: '#ECE2D6',
  borderStrong: '#DDD0C0',

  // Text hierarchy (deep warm plum-slate for crisp legibility on cream)
  textPrimary: '#231942',
  textSecondary: '#4A3F6B',
  textMuted: '#786F94',
  textSubtle: '#9F96B5',
  white: '#FFFFFF',

  // Playful brand & semantic accents
  accent: '#FF6B6B',       // joyful coral-red
  accentBright: '#FF4F6D', // vibrant berry coral
  accentSoft: 'rgba(255, 107, 107, 0.14)',
  purple: '#8B5CF6',       // playful lavender-violet
  purpleSoft: 'rgba(139, 92, 246, 0.14)',
  amber: '#F59E0B',        // sunny honey
  amberSoft: 'rgba(245, 158, 11, 0.16)',
  rose: '#EC4899',         // bubblegum rose
  dangerSoft: 'rgba(236, 72, 153, 0.14)',
  sky: '#0EA5E9',          // bright sky
  skySoft: 'rgba(14, 165, 233, 0.14)',
  mint: '#10B981',         // fresh mint
  mintSoft: 'rgba(16, 185, 129, 0.14)',
  peachSoft: '#FFE8D6',
  lavenderSoft: '#F3E8FF',
  butterSoft: '#FEF3C7',
  overlay: 'rgba(35, 25, 66, 0.45)',
} as const;

export const HabitColors = [
  '#FF6B6B', // coral
  '#10B981', // mint
  '#8B5CF6', // violet
  '#F59E0B', // sunny amber
  '#0EA5E9', // sky blue
  '#EC4899', // bubblegum pink
] as const;

export const Radii = {
  xs: 8,
  sm: 12,
  md: 18,
  lg: 24,
  xl: 30,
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
    shadowColor: '#231942',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.06,
    shadowRadius: 14,
    elevation: 3,
  },
  soft: {
    shadowColor: '#FF6B6B',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 6,
  },
} as const;
