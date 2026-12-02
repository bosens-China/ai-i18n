export interface ReviewMessages {
  title: string;
  localeLabel: string;
  allLocales: string;
  themeAuto: string;
  themeLight: string;
  themeDark: string;
  viewByEntry: string;
  viewByLocale: string;
  overridden: string;
  noTargetLocale: string;
  noTargetLocaleDesc: (sourceLang: string) => string;
  searchPlaceholder: string;
  clearSearch: string;
  filterAll: string;
  filterMissing: string;
  filterManual: string;
  rescan: string;
  rescanning: string;
  allEntries: string;
  filesHeading: string;
  entriesCount: (visible: number, total: number) => string;
  missingCount: (count: number) => string;
  statusMissing: string;
  statusManual: string;
  sharedFiles: (count: number) => string;
  linePrefix: string;
  baseLabel: string;
  manualLabel: string;
  effective: string;
  editLayer: string;
  baseNotice: (value: string) => string;
  manualNotice: (value: string) => string;
  switchLayer: (name: string) => string;
  notFilled: string;
  edit: string;
  fillTranslation: string;
  cancel: string;
  basePlaceholder: string;
  manualPlaceholder: string;
  save: string;
  saving: string;
  clear: string;
  clearing: string;
  unsaved: string;
  shortcutHint: string;
  fallbackNotice: (value: string) => string;
  placeholderMismatch: (
    missing: readonly string[],
    extra: readonly string[],
  ) => string;
  loading: string;
  loadFailed: string;
  retry: string;
  emptyProject: string;
  emptyProjectDesc: string;
  emptyFilter: string;
  emptyFilterInFile: (otherMatches: number) => string;
  showAllFiles: string;
  resetFilters: string;
  toastSaved: string;
  toastCleared: string;
  toastScanned: (count: number) => string;
  toastNoChanges: string;
  toastPlaceholderError: string;
  networkError: string;
}

const ZH: ReviewMessages = {
  title: 'ai-i18n Review',
  localeLabel: '目标语言',
  allLocales: '全部语言',
  themeAuto: '主题：跟随系统',
  themeLight: '主题：浅色',
  themeDark: '主题：深色',
  viewByEntry: '按文案',
  viewByLocale: '按语言',
  overridden: '已覆盖',
  noTargetLocale: '未配置目标语言',
  noTargetLocaleDesc: (sourceLang) =>
    `当前仅检测到源语言（${sourceLang}），请先在 ai-i18n 配置中添加目标语言后再进行审校。`,
  searchPlaceholder: '搜索原文、译文、key 或路径…',
  clearSearch: '清除搜索',
  filterAll: '全部',
  filterMissing: '只看缺译',
  filterManual: '已校准',
  rescan: '重新扫描',
  rescanning: '扫描中…',
  allEntries: '全部文案',
  filesHeading: '文件目录',
  entriesCount: (visible, total) =>
    visible === total ? `${total} 条文案` : `显示 ${visible} / ${total} 条`,
  missingCount: (count) => `${count} 条缺译`,
  statusMissing: '缺译',
  statusManual: '人工校准',
  sharedFiles: (count) => `共享 · ${count} 个文件`,
  linePrefix: 'L',
  baseLabel: '基础译文',
  manualLabel: '人工校准',
  effective: '当前生效',
  editLayer: '编辑层',
  baseNotice: (value) => `基础译文：${value}`,
  manualNotice: (value) => `人工校准优先：${value}`,
  switchLayer: (name) => `切换到${name}`,
  notFilled: '未填写',
  edit: '编辑',
  fillTranslation: '补充译文',
  cancel: '取消',
  basePlaceholder: '尚未填写基础译文…',
  manualPlaceholder: '可选：覆盖基础译文…',
  save: '保存',
  saving: '保存中…',
  clear: '清空',
  clearing: '清空中…',
  unsaved: '未保存',
  shortcutHint: '⌘/Ctrl + S 保存',
  fallbackNotice: (value) => `缺译（运行时暂借全局译文：${value}）`,
  placeholderMismatch: (missing, extra) => {
    const parts: string[] = [];
    if (missing.length) parts.push(`缺少占位符：${missing.join('、')}`);
    if (extra.length) parts.push(`多余占位符：${extra.join('、')}`);
    return parts.join('；');
  },
  loading: '正在加载翻译快照…',
  loadFailed: '加载翻译快照失败',
  retry: '重试',
  emptyProject: '暂未扫描到文案',
  emptyProjectDesc: '点击「重新扫描」遍历应用入口并建立最新文案索引。',
  emptyFilter: '当前筛选条件下没有匹配的文案。',
  emptyFilterInFile: (otherMatches) =>
    `当前文件内无匹配文案，其他文件中共有 ${otherMatches} 条匹配。`,
  showAllFiles: '查看全部文案',
  resetFilters: '重置筛选',
  toastSaved: '已保存，业务页已热更新',
  toastCleared: '已清空该层译文，业务页已热更新',
  toastScanned: (count) => `扫描完成，共 ${count} 条文案`,
  toastNoChanges: '当前译文没有未保存的修改',
  toastPlaceholderError: '模板占位符与原文不一致，无法保存',
  networkError: '网络请求失败，请确认 Vite 开发服务器仍在运行。',
};

const EN: ReviewMessages = {
  title: 'ai-i18n Review',
  localeLabel: 'Target locale',
  allLocales: 'All languages',
  themeAuto: 'Theme: system',
  themeLight: 'Theme: light',
  themeDark: 'Theme: dark',
  viewByEntry: 'By message',
  viewByLocale: 'By language',
  overridden: 'Overridden',
  noTargetLocale: 'No target locales configured',
  noTargetLocaleDesc: (sourceLang) =>
    `Only the source locale (${sourceLang}) is configured. Add target locales in your ai-i18n config to review translations.`,
  searchPlaceholder: 'Search source, translation, key or path…',
  clearSearch: 'Clear search',
  filterAll: 'All',
  filterMissing: 'Missing',
  filterManual: 'Calibrated',
  rescan: 'Rescan',
  rescanning: 'Scanning…',
  allEntries: 'All entries',
  filesHeading: 'Files',
  entriesCount: (visible, total) =>
    visible === total
      ? `${total} ${total === 1 ? 'entry' : 'entries'}`
      : `${visible} / ${total} entries`,
  missingCount: (count) => `${count} missing`,
  statusMissing: 'Missing',
  statusManual: 'Manual',
  sharedFiles: (count) => `Shared · ${count} files`,
  linePrefix: 'L',
  baseLabel: 'Base',
  manualLabel: 'Manual override',
  effective: 'In use',
  editLayer: 'Editing layer',
  baseNotice: (value) => `Base: ${value}`,
  manualNotice: (value) => `Manual overrides: ${value}`,
  switchLayer: (name) => `Switch to ${name}`,
  notFilled: 'Not set',
  edit: 'Edit',
  fillTranslation: 'Add translation',
  cancel: 'Cancel',
  basePlaceholder: 'No base translation yet…',
  manualPlaceholder: 'Optional: overrides base translation…',
  save: 'Save',
  saving: 'Saving…',
  clear: 'Clear',
  clearing: 'Clearing…',
  unsaved: 'Unsaved',
  shortcutHint: '⌘/Ctrl + S to save',
  fallbackNotice: (value) =>
    `Missing (runtime falls back to global translation: ${value})`,
  placeholderMismatch: (missing, extra) => {
    const parts: string[] = [];
    if (missing.length) parts.push(`Missing tokens: ${missing.join(', ')}`);
    if (extra.length) parts.push(`Unexpected tokens: ${extra.join(', ')}`);
    return parts.join('; ');
  },
  loading: 'Loading translation snapshot…',
  loadFailed: 'Failed to load translation snapshot',
  retry: 'Retry',
  emptyProject: 'No messages found',
  emptyProjectDesc:
    'Click "Rescan" to traverse application entries and rebuild the message index.',
  emptyFilter: 'No entries match the current search or filter.',
  emptyFilterInFile: (otherMatches) =>
    `No matches in this file. ${otherMatches} matching ${otherMatches === 1 ? 'entry exists' : 'entries exist'} across other files.`,
  showAllFiles: 'View all entries',
  resetFilters: 'Reset filters',
  toastSaved: 'Saved — app hot-updated',
  toastCleared: 'Cleared translation layer — app hot-updated',
  toastScanned: (count) => `Scan complete — ${count} entries`,
  toastNoChanges: 'No unsaved changes in this field',
  toastPlaceholderError: 'Template placeholders do not match the source text',
  networkError:
    'Request failed. Make sure the Vite dev server is still running.',
};

/** 根据浏览器首选语言选择中英文文案。 */
export function isChineseLocale(
  language = typeof navigator !== 'undefined' ? navigator.language : 'en',
): boolean {
  return language.toLowerCase().startsWith('zh');
}

export function getMessages(
  language = typeof navigator !== 'undefined' ? navigator.language : 'en',
): ReviewMessages {
  return isChineseLocale(language) ? ZH : EN;
}
