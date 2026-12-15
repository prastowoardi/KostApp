/**
 * Resolved hex color tokens matching global.css & styles/theme.js.
 * Use these for native RN props (Ionicons color, ActivityIndicator color,
 * TextInput placeholderTextColor, LinearGradient colors) where CSS variables
 * like hsl(var(--...)) are not resolved by NativeWind.
 */
export const uiColors = {
  background: '#f8fafc',
  foreground: '#0f172a',
  card: '#ffffff',
  primary: '#2563eb',
  primaryForeground: '#ffffff',
  navy: '#0f172a',
  navyDark: '#090d16',
  navySlate: '#1e293b',
  navyRoyal: '#1e3a8a',
  blueLight: '#3b82f6',
  blueSky: '#38bdf8',
  blueSoft: '#eff6ff',
  secondary: '#f1f5f9',
  secondaryForeground: '#334155',
  muted: '#f1f5f9',
  mutedForeground: '#64748b',
  subtleForeground: '#94a3b8',
  border: '#e2e8f0',
  input: '#cbd5e1',
  success: '#10b981',
  successDark: '#059669',
  successSoft: '#ecfdf5',
  warning: '#f59e0b',
  warningDark: '#d97706',
  warningSoft: '#fffbeb',
  destructive: '#ef4444',
  destructiveDark: '#b91c1c',
  destructiveSoft: '#fef2f2',
  whatsapp: '#16a34a',
  whatsappLight: '#25D366',
  white: '#ffffff',
};

export const headerGradient = ['#0f172a', '#1e3a8a'] as const;
export const primaryGradient = ['#1e3a8a', '#2563eb'] as const;
