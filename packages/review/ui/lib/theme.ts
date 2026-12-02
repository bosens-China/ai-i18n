export type ThemeMode = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'ai-i18n:review-theme';
const DARK_QUERY = '(prefers-color-scheme: dark)';

export function readTheme(): ThemeMode {
  const stored = localStorage.getItem(STORAGE_KEY);
  return stored === 'light' || stored === 'dark' ? stored : 'auto';
}

export function storeTheme(mode: ThemeMode): void {
  localStorage.setItem(STORAGE_KEY, mode);
}

function prefersDark(): boolean {
  return window.matchMedia(DARK_QUERY).matches;
}

/** 把模式落到 `<html class="dark">`，auto 时跟随系统。 */
export function applyTheme(mode: ThemeMode): void {
  const dark = mode === 'dark' || (mode === 'auto' && prefersDark());
  document.documentElement.classList.toggle('dark', dark);
  document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
}

/** 订阅系统主题变化，返回取消订阅函数。 */
export function watchSystemTheme(onChange: () => void): () => void {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
}

export function nextTheme(mode: ThemeMode): ThemeMode {
  if (mode === 'auto') return 'light';
  if (mode === 'light') return 'dark';
  return 'auto';
}
