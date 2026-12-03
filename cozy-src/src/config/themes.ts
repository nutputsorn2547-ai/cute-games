/** UI colour tokens. Applied as CSS variables (--c-<token>) on <html>; Tailwind reads them. */
export const TOKENS = ['bg', 'primary', 'secondary', 'accent', 'button', 'text', 'card', 'border'] as const;
export type Token = (typeof TOKENS)[number];
export type Palette = Record<Token, string>;

export const TOKEN_LABELS: Record<Token, string> = {
  bg: 'พื้นหลัง',
  primary: 'สีหลัก',
  secondary: 'สีรอง',
  accent: 'สีเน้น',
  button: 'ปุ่ม',
  text: 'ตัวอักษร',
  card: 'การ์ด',
  border: 'เส้นขอบ',
};

export interface ThemePreset {
  id: string;
  name: string;
  light: Palette;
  dark: Palette;
}

export const THEMES: ThemePreset[] = [
  {
    id: 'cream-latte',
    name: 'Cream Latte',
    light: { bg: '#fbf3e9', primary: '#c98b5e', secondary: '#f1dcc4', accent: '#ff9fae', button: '#c98b5e', text: '#4a3a32', card: '#fffaf4', border: '#ecd9c5' },
    dark: { bg: '#2a221e', primary: '#e0a77c', secondary: '#4a3a30', accent: '#ff9fae', button: '#d39668', text: '#f6ebe0', card: '#352b26', border: '#4f4038' },
  },
  {
    id: 'lavender-dream',
    name: 'Lavender Dream',
    light: { bg: '#f5f0ff', primary: '#9a7fe0', secondary: '#e6dcff', accent: '#ff9ec8', button: '#9a7fe0', text: '#3e3552', card: '#fdfbff', border: '#e2d8f7' },
    dark: { bg: '#231f30', primary: '#b6a0f2', secondary: '#3a3150', accent: '#ff9ec8', button: '#a68ae8', text: '#efe9ff', card: '#2d2840', border: '#463d5e' },
  },
  {
    id: 'sage-garden',
    name: 'Sage Garden',
    light: { bg: '#f1f5ec', primary: '#7fa86f', secondary: '#dce8d2', accent: '#f4b77a', button: '#7fa86f', text: '#33402f', card: '#fbfdf8', border: '#d6e2cc' },
    dark: { bg: '#1e251c', primary: '#9cc58b', secondary: '#33402e', accent: '#f4b77a', button: '#8bb77a', text: '#e9f2e3', card: '#273024', border: '#3d4a38' },
  },
  {
    id: 'blue-sky',
    name: 'Blue Sky',
    light: { bg: '#eef6ff', primary: '#5f9be0', secondary: '#d6e8fb', accent: '#ffc66e', button: '#5f9be0', text: '#2d3b52', card: '#fafdff', border: '#d3e3f5' },
    dark: { bg: '#1a2230', primary: '#7fb2ee', secondary: '#2c3a50', accent: '#ffc66e', button: '#6aa3e6', text: '#e6f0ff', card: '#222c3c', border: '#36455c' },
  },
];

export type DarkMode = 'light' | 'dark' | 'system';

export interface ThemeSettings {
  presetId: string;
  mode: DarkMode;
  /** player overrides per mode, applied on top of the preset */
  custom: { light: Partial<Palette>; dark: Partial<Palette> };
}

export const DEFAULT_THEME: ThemeSettings = { presetId: 'cream-latte', mode: 'system', custom: { light: {}, dark: {} } };

export function resolvePalette(t: ThemeSettings, prefersDark: boolean): { palette: Palette; dark: boolean } {
  const preset = THEMES.find(p => p.id === t.presetId) ?? THEMES[0];
  const dark = t.mode === 'dark' || (t.mode === 'system' && prefersDark);
  const base = dark ? preset.dark : preset.light;
  const over = (dark ? t.custom.dark : t.custom.light) ?? {};
  const palette = { ...base };
  for (const k of TOKENS) {
    const v = over[k];
    if (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v)) palette[k] = v;
  }
  return { palette, dark };
}
