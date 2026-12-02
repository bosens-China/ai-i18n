import { createRoot } from 'react-dom/client';
import { App } from './app.js';
import './styles.css';

// 跟随系统深浅色，避免在审校页里再做一套主题切换。
document.documentElement.classList.toggle(
  'dark',
  window.matchMedia('(prefers-color-scheme: dark)').matches,
);

createRoot(document.getElementById('root')!).render(<App />);
