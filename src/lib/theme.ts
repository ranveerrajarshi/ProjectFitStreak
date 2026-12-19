export type ThemeMode = 'light' | 'dark';

export type AccentId = 'coral' | 'cobalt' | 'emerald' | 'amber' | 'rose';

export interface AccentOption {
  id: AccentId;
  label: string;
  swatch: string;
  hover: string;
  softLight: string;
  softDark: string;
  textLight: string;
  textDark: string;
  barTrackMuted: string;
  description: string;
}

export const ACCENT_OPTIONS: AccentOption[] = [
  {
    id: 'coral',
    label: 'Coral Blaze',
    swatch: '#F05A3E',
    hover: '#D9482E',
    softLight: '#FFF1EE',
    softDark: 'rgba(240, 90, 62, 0.16)',
    textLight: '#B83219',
    textDark: '#FF9B87',
    barTrackMuted: '#FED7AA',
    description: 'Energetic track orange-coral',
  },
  {
    id: 'cobalt',
    label: 'Cobalt Pulse',
    swatch: '#2563EB',
    hover: '#1D4ED8',
    softLight: '#EFF6FF',
    softDark: 'rgba(59, 130, 246, 0.18)',
    textLight: '#1D4ED8',
    textDark: '#93C5FD',
    barTrackMuted: '#BFDBFE',
    description: 'Crisp athletic electric blue',
  },
  {
    id: 'emerald',
    label: 'Emerald Pace',
    swatch: '#059669',
    hover: '#047857',
    softLight: '#ECFDF5',
    softDark: 'rgba(16, 185, 129, 0.18)',
    textLight: '#047857',
    textDark: '#6EE7B7',
    barTrackMuted: '#A7F3D0',
    description: 'Fresh endurance green',
  },
  {
    id: 'amber',
    label: 'Amber Volt',
    swatch: '#D97706',
    hover: '#B45309',
    softLight: '#FFFBEB',
    softDark: 'rgba(245, 158, 11, 0.18)',
    textLight: '#B45309',
    textDark: '#FCD34D',
    barTrackMuted: '#FDE68A',
    description: 'Warm sunlit gold',
  },
  {
    id: 'rose',
    label: 'Rose Sprint',
    swatch: '#E11D48',
    hover: '#BE123C',
    softLight: '#FFF1F2',
    softDark: 'rgba(244, 63, 94, 0.18)',
    textLight: '#BE123C',
    textDark: '#FDA4AF',
    barTrackMuted: '#FECDD3',
    description: 'High-energy runner crimson',
  },
];

export interface ThemePreferences {
  mode: ThemeMode;
  accent: AccentId;
  sidebarCollapsed: boolean;
}

const THEME_KEY = 'fitstreak_theme_v1';

export function getAccentOption(id: AccentId): AccentOption {
  return ACCENT_OPTIONS.find((item) => item.id === id) ?? ACCENT_OPTIONS[0];
}

export function loadThemePrefs(): ThemePreferences {
  try {
    const raw = window.localStorage.getItem(THEME_KEY);
    if (!raw) {
      const prefersDark =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-color-scheme: dark)').matches;
      return {
        mode: prefersDark ? 'dark' : 'light',
        accent: 'coral',
        sidebarCollapsed: false,
      };
    }
    const parsed = JSON.parse(raw) as Partial<ThemePreferences>;
    const validMode: ThemeMode = parsed.mode === 'dark' ? 'dark' : 'light';
    const validAccent: AccentId = ACCENT_OPTIONS.some((a) => a.id === parsed.accent)
      ? (parsed.accent as AccentId)
      : 'coral';
    return {
      mode: validMode,
      accent: validAccent,
      sidebarCollapsed: Boolean(parsed.sidebarCollapsed),
    };
  } catch {
    return {
      mode: 'light',
      accent: 'coral',
      sidebarCollapsed: false,
    };
  }
}

export function saveThemePrefs(prefs: ThemePreferences): void {
  try {
    window.localStorage.setItem(THEME_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage errors
  }
}

export function applyThemeToDocument(mode: ThemeMode, accent: AccentId): void {
  const root = document.documentElement;
  if (mode === 'dark') {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.setAttribute('data-accent', accent);
  root.style.colorScheme = mode;
}
