import { Monitor, Moon, Sun } from 'lucide-react';
import type { ReviewMessages } from '../lib/i18n.js';
import type { ThemeMode } from '../lib/theme.js';
import { Button } from './ui/button.js';

export interface ThemeToggleProps {
  mode: ThemeMode;
  messages: ReviewMessages;
  onToggle: () => void;
}

/** 主题按钮：auto → light → dark 循环，图标表示当前模式。 */
export function ThemeToggle({ mode, messages, onToggle }: ThemeToggleProps) {
  const label =
    mode === 'auto'
      ? messages.themeAuto
      : mode === 'dark'
        ? messages.themeDark
        : messages.themeLight;
  const Icon = mode === 'auto' ? Monitor : mode === 'dark' ? Moon : Sun;

  return (
    <Button
      variant="ghost"
      size="icon"
      data-slot="theme-toggle"
      data-mode={mode}
      title={label}
      aria-label={label}
      onClick={onToggle}
    >
      <Icon />
    </Button>
  );
}
