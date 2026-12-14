export interface ColorTokens {
  readonly background: string;
  readonly backgroundSoft: string;
  readonly surface: string;
  readonly surfaceElevated: string;
  readonly chipSurface: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly border: string;
  readonly accent: string;
  readonly accentDark: string;
  readonly accentSoft: string;
  readonly accentText: string;
  readonly verifiedBg: string;
  readonly verifiedText: string;
  readonly estimatedBg: string;
  readonly estimatedText: string;
  readonly unavailableBg: string;
  readonly unavailableText: string;
  readonly dangerBg: string;
  readonly dangerText: string;
}

export const lightColors: ColorTokens = {
  background: '#F4F7FC',
  backgroundSoft: '#E6F0FF',
  surface: '#FFFFFF',
  surfaceElevated: '#EEF4FF',
  chipSurface: 'rgba(255, 255, 255, 0.88)',
  textPrimary: '#0F1B33',
  textSecondary: '#4A5B7A',
  border: '#DCE6F5',
  accent: '#0A47C2',
  accentDark: '#073596',
  accentSoft: '#E2ECFF',
  accentText: '#FFFFFF',
  verifiedBg: '#E7F6EC',
  verifiedText: '#14532D',
  estimatedBg: '#FEF3C7',
  estimatedText: '#78350F',
  unavailableBg: '#F3F4F6',
  unavailableText: '#374151',
  dangerBg: '#FEE2E2',
  dangerText: '#7F1D1D',
};

export const darkColors: ColorTokens = {
  background: '#0B111A',
  backgroundSoft: '#121E30',
  surface: '#131C29',
  surfaceElevated: '#1C2838',
  chipSurface: 'rgba(28, 40, 56, 0.90)',
  textPrimary: '#F3F4F6',
  textSecondary: '#B6C2D2',
  border: '#2A374A',
  accent: '#4E8DF5',
  accentDark: '#2F6FD8',
  accentSoft: '#1B2E4B',
  accentText: '#FFFFFF',
  verifiedBg: '#123624',
  verifiedText: '#86EFAC',
  estimatedBg: '#3D2C10',
  estimatedText: '#FDE68A',
  unavailableBg: '#1F2937',
  unavailableText: '#D1D5DB',
  dangerBg: '#3F1519',
  dangerText: '#FCA5A5',
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  pill: 999,
} as const;

export const layout = {
  minTouchTarget: 44,
} as const;

export const typography = {
  title: { fontSize: 22, fontWeight: '700' as const, lineHeight: 28 },
  heading: { fontSize: 17, fontWeight: '600' as const, lineHeight: 24 },
  body: { fontSize: 15, fontWeight: '400' as const, lineHeight: 22 },
  caption: { fontSize: 13, fontWeight: '500' as const, lineHeight: 18 },
} as const;

export function getMotionDuration(baseMs: number, reduceMotion: boolean): number {
  return reduceMotion ? 0 : baseMs;
}
