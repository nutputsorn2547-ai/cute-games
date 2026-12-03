import { useEffect, useState } from 'react';
import { resolvePalette, TOKENS } from '../config/themes';
import { useGame } from '../state/store';

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Readable text colour for a filled background. */
export function onColor(bg: string): string {
  return luminance(bg) > 0.42 ? '#2f2622' : '#ffffff';
}

/** Writes the active palette to CSS variables on <html> (the single source for all UI colours). */
export function ThemeApplier() {
  const theme = useGame(s => s.save.settings.theme);
  const [prefersDark, setPrefersDark] = useState(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const f = () => setPrefersDark(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  useEffect(() => {
    const { palette, dark } = resolvePalette(theme, prefersDark);
    const root = document.documentElement;
    for (const k of TOKENS) root.style.setProperty(`--c-${k}`, palette[k]);
    root.style.setProperty('--c-on-button', onColor(palette.button));
    root.style.setProperty('--c-on-primary', onColor(palette.primary));
    root.style.colorScheme = dark ? 'dark' : 'light';
    root.dataset.theme = dark ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', palette.bg);
  }, [theme, prefersDark]);
  return null;
}
