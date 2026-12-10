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
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' || (theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches) ? '#000000' : '#F5F5F7');
  }, [theme]);
  return (
    <div className="seg seg--full" role="group" aria-label="Farbschema">
      {THEMES.map((t) => <button key={t} type="button" aria-pressed={theme === t} onClick={() => setTheme(t)}>{LABEL[t]}</button>)}
    </div>
  );
}
