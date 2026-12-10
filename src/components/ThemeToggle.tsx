import { useEffect } from 'react';
import { usePersistentState } from '../hooks/usePersistentState';

type Theme = 'auto' | 'light' | 'dark';
const THEMES: readonly Theme[] = ['auto', 'light', 'dark'];
const LABEL: Record<Theme, string> = { auto: 'Automatisch', light: 'Hell', dark: 'Dunkel' };

/** Farbschema: folgt standardmäßig dem System (prefers-color-scheme), manuell umschaltbar. */
export function ThemeToggle() {
  const [theme, setTheme] = usePersistentState<Theme>('mtg.ui.theme', 'auto', THEMES);
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', theme);
  }, [theme]);
  return (
    <label className="themetoggle inline">
      Farbschema{' '}
      <select value={theme} onChange={(e) => setTheme(e.target.value as Theme)} aria-label="Farbschema">
        {THEMES.map((t) => <option key={t} value={t}>{LABEL[t]}</option>)}
      </select>
    </label>
  );
}
