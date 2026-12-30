import { styleText } from 'node:util';

export type TerminalDiagnosticTone = 'info' | 'warning' | 'error' | 'timing';

const AI_I18N_PREFIX = /^\[ai-i18n(?::[a-z-]+)?\]/;

export function formatTerminalDiagnostic(
  message: string,
  tone: TerminalDiagnosticTone,
): string {
  return message.replace(AI_I18N_PREFIX, (prefix) => stylePrefix(prefix, tone));
}

function stylePrefix(prefix: string, tone: TerminalDiagnosticTone): string {
  // 使用嵌套调用而非数组参数，以兼容 Node 20.19 的 styleText 签名。
  const bold = styleText('bold', prefix);
  switch (tone) {
    case 'warning':
      return styleText('yellow', bold);
    case 'error':
      return styleText('red', bold);
    case 'timing':
      return styleText('dim', bold);
    default:
      return styleText('cyan', bold);
  }
}
