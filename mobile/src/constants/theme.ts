// Дизайн-система Car Check: цвета, отступы, скругления, типографика.

export const colors = {
  background: '#F4F6FA',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF1F6',
  ink: '#0B1426',
  text: '#1D2433',
  muted: '#667085',
  border: '#E3E7EE',
  primary: '#1F4DF5',
  primaryDark: '#1638B8',
  primarySoft: '#E7EDFF',
  onPrimary: '#FFFFFF',
  accent: '#FFB020',
  accentSoft: '#FFF4DB',
  success: '#12A15E',
  successSoft: '#E3F6EC',
  warning: '#E07B00',
  warningSoft: '#FFF0DC',
  danger: '#E5372B',
  dangerSoft: '#FDE8E6',
  navy: '#0E1E45',
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const type = {
  hero: { fontSize: 30, fontWeight: '800' as const, color: colors.ink, letterSpacing: -0.5 },
  title: { fontSize: 22, fontWeight: '800' as const, color: colors.ink, letterSpacing: -0.3 },
  heading: { fontSize: 17, fontWeight: '700' as const, color: colors.ink },
  body: { fontSize: 15, color: colors.text, lineHeight: 21 },
  small: { fontSize: 13, color: colors.muted, lineHeight: 18 },
  label: { fontSize: 13, fontWeight: '600' as const, color: colors.text },
};
