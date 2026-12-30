import {
  resolvePersistenceKey,
  readPersistedLang,
  writePersistedLang,
} from './runtime-persistence.js';
import {
  applyModuleMessages,
  assertModuleId,
  validateLocaleMessages,
  validateLocaleLoaders,
  validateRuntimeOptions,
} from './runtime-validation.js';
import type { LangOption, TranslationValue } from './schema.js';
import { diagnosticMessage } from './diagnostics.js';
import { hasSameTemplateTokens } from './template.js';
import { createTranslate, type Translate } from './translate.js';
import { createMessageId } from './message-id.js';

export type ModuleMessages = Record<string, Record<string, TranslationValue>>;

export type LocaleMessages = Record<string, TranslationValue>;
export type LocaleLoader = () => Promise<LocaleMessages>;

export type LangLoadState =
  | Readonly<{ status: 'idle'; targetLang: null; error: null }>
  | Readonly<{ status: 'loading'; targetLang: string; error: null }>
  | Readonly<{ status: 'error'; targetLang: string; error: unknown }>;

export interface I18nRuntimeOptions {
  sourceLang: string;
  defaultLang: string;
  locales: readonly LangOption[];
  /** @internal 只在已激活模块的语言包尚未全部加载时返回 Promise。 */
  loadActiveLocale?: (
    locale: string,
  ) => Promise<LocaleMessages> | LocaleMessages;
  localeLoaders?: Readonly<Record<string, LocaleLoader>>;
  persist?: boolean | { key: string };
}

export interface I18nRuntime {
  readonly ready: Promise<void>;
  t: Translate;
  translate(
    messageId: string,
    sourceFallback: string,
    fallbackMessageId?: string,
  ): string;
  refreshLang(): Promise<void>;
  setLang(value: string): Promise<void>;
  getLang(): string;
  getLangs(): readonly LangOption[];
  getLangLoadState(): LangLoadState;
  subscribe(listener: () => void): () => void;
  registerModule(moduleId: string, messages: ModuleMessages): void;
  replaceModule(moduleId: string, messages: ModuleMessages): void;
  unregisterModule(moduleId: string): void;
  replaceLocale(locale: string, messages: LocaleMessages): boolean;
}

export function createI18nRuntime(options: I18nRuntimeOptions): I18nRuntime {
  const locales = options.locales.map((locale) => ({ ...locale }));
  const localeValues = validateRuntimeOptions(
    locales,
    options.sourceLang,
    options.defaultLang,
  );
  const listeners = new Set<() => void>();
  const localeLoaders = options.localeLoaders;
  const lazy =
    localeLoaders !== undefined || options.loadActiveLocale !== undefined;
  const persistenceKey = resolvePersistenceKey(options.persist);
  const initialLang =
    readPersistedLang(persistenceKey, localeValues) ?? options.defaultLang;
  const loadedLocales = new Map<string, LocaleMessages>();
  const pendingLocaleUpdates = new Map<string, LocaleMessages>();
  const localeUpdateVersions = new Map<string, number>();
  const localeLoads = new Map<string, Promise<LocaleMessages>>();
  const templateWarnings = new Set<string>();
  const allowedLocales = lazy ? new Set([options.sourceLang]) : localeValues;
  const expectedLocaleCount = lazy ? 1 : locales.length;
  let modules = new Map<string, ModuleMessages>();
  let catalog = new Map<string, Map<string, TranslationValue>>(
    locales.map((locale) => [locale.value, new Map()]),
  );
  let currentLang = lazy ? options.sourceLang : initialLang;
  let langLoadState: LangLoadState = idleLangLoadState;
  let languageRequest = 0;
  let activeRevision = 0;
  let pendingChange: { locale: string; task: Promise<void> } | undefined;
  let ready: Promise<void> = Promise.resolve();

  validateLocaleLoaders(localeLoaders, localeValues, options.sourceLang);

  function rebuild(nextModules: Map<string, ModuleMessages>) {
    const nextCatalog = new Map<string, Map<string, TranslationValue>>(
      locales.map((locale) => [locale.value, new Map()]),
    );
    for (const [id, data] of nextModules)
      applyModuleMessages(
        nextCatalog,
        id,
        data,
        allowedLocales,
        expectedLocaleCount,
      );
    for (const [locale, messages] of loadedLocales)
      nextCatalog.set(locale, new Map(Object.entries(messages)));
    modules = nextModules;
    catalog = nextCatalog;
  }

  function registerModule(moduleId: string, messages: ModuleMessages) {
    assertModuleId(moduleId);
    // 已注册模块可能删改旧键，回退到全量重建以保持语义一致。
    if (modules.has(moduleId)) return replaceModule(moduleId, messages);
    applyModuleMessages(
      catalog,
      moduleId,
      messages,
      allowedLocales,
      expectedLocaleCount,
      true,
    );
    modules.set(moduleId, messages);
    notify();
  }

  function replaceModule(moduleId: string, messages: ModuleMessages) {
    assertModuleId(moduleId);
    const nextModules = new Map(modules);
    nextModules.set(moduleId, messages);
    rebuild(nextModules);
    notify();
  }

  function notify() {
    listeners.forEach((listener) => listener());
  }

  function updateLangLoadState(nextState: LangLoadState): boolean {
    if (
      langLoadState.status === nextState.status &&
      langLoadState.targetLang === nextState.targetLang &&
      langLoadState.error === nextState.error
    ) {
      return false;
    }
    langLoadState = nextState;
    return true;
  }

  function translate(
    messageId: string,
    sourceFallback: string,
    fallbackMessageId?: string,
  ) {
    const messages = catalog.get(currentLang);
    let value = messages?.get(messageId);
    if (value === null || value === undefined) {
      // 仅在未命中时按需计算全局回退键，且回退键不同才二次查表。
      const nextId = fallbackMessageId ?? createMessageId(sourceFallback);
      if (nextId && nextId !== messageId) {
        messageId = nextId;
        value = messages?.get(messageId);
      }
    }
    if (value !== null && value !== undefined) {
      if (!hasSameTemplateTokens(sourceFallback, value)) {
        const warningKey = `${currentLang}\0${messageId}\0${value}`;
        if (!templateWarnings.has(warningKey)) {
          templateWarnings.add(warningKey);
          console.warn(
            diagnosticMessage(
              `[ai-i18n] locale“${currentLang}”的消息“${messageId}”模板占位符与源文不一致。`,
              `[ai-i18n] locale "${currentLang}" message "${messageId}" template placeholders differ from source.`,
            ),
          );
        }
      }
      return value;
    }
    return sourceFallback;
  }

  async function loadLocale(locale: string): Promise<LocaleMessages> {
    const loaded = loadedLocales.get(locale);
    if (loaded) return loaded;
    const pending = localeLoads.get(locale);
    if (pending) return pending;
    const loader = localeLoaders?.[locale];
    if (!loader) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 无法加载 locale“${locale}”。`,
          `[ai-i18n] locale "${locale}" cannot be loaded.`,
        ),
      );
    }
    const promise = loader()
      .then((messages) => {
        validateLocaleMessages(locale, messages);
        const current = pendingLocaleUpdates.get(locale) ?? messages;
        pendingLocaleUpdates.delete(locale);
        loadedLocales.set(locale, current);
        rebuild(modules);
        return current;
      })
      .finally(() => localeLoads.delete(locale));
    localeLoads.set(locale, promise);
    return promise;
  }

  async function changeLang(value: string, persist: boolean) {
    if (!localeValues.has(value)) {
      throw new RangeError(
        diagnosticMessage(
          `[ai-i18n] 不支持 locale“${value}”。`,
          `[ai-i18n] unsupported locale "${value}".`,
        ),
      );
    }
    const request = ++languageRequest;
    let revision = activeRevision;
    const active =
      value === options.sourceLang
        ? undefined
        : options.loadActiveLocale?.(value);
    const needsLoad =
      active instanceof Promise ||
      (!!localeLoaders &&
        value !== options.sourceLang &&
        !loadedLocales.has(value));
    if (
      needsLoad &&
      updateLangLoadState(
        Object.freeze({ status: 'loading', targetLang: value, error: null }),
      )
    ) {
      notify();
    }
    let localeChanged = false;
    try {
      if (active) {
        const updateVersion = localeUpdateVersions.get(value) ?? 0;
        let messages = active instanceof Promise ? await active : active;
        // 切换期间若新页面激活，原 setLang 和页面加载共同等待最新一组资源。
        while (request === languageRequest && revision !== activeRevision) {
          revision = activeRevision;
          messages = await options.loadActiveLocale!(value);
        }
        if (request === languageRequest) {
          if (pendingLocaleUpdates.has(value)) {
            // 优先保留等待期间到达的 HMR 更新，避免被在途旧响应覆盖。
            const updated = pendingLocaleUpdates.get(value)!;
            pendingLocaleUpdates.delete(value);
            loadedLocales.set(value, updated);
            rebuild(modules);
            localeChanged = true;
          } else if (
            (localeUpdateVersions.get(value) ?? 0) === updateVersion &&
            loadedLocales.get(value) !== messages
          ) {
            validateLocaleMessages(value, messages);
            loadedLocales.set(value, messages);
            rebuild(modules);
            localeChanged = true;
          }
        }
      } else if (needsLoad) await loadLocale(value);
    } catch (error: unknown) {
      // 旧请求仍按自身结果结束，但只有最后一次请求可以覆盖全局加载状态。
      if (
        request === languageRequest &&
        updateLangLoadState(
          Object.freeze({ status: 'error', targetLang: value, error }),
        )
      ) {
        notify();
      }
      throw error;
    }
    if (request !== languageRequest) return;

    const changed = value !== currentLang;
    currentLang = value;
    if (persist) writePersistedLang(persistenceKey, value);
    const stateChanged = updateLangLoadState(idleLangLoadState);
    if (changed || stateChanged || localeChanged) {
      notify();
    }
  }

  function startChange(locale: string, persist: boolean) {
    const task = changeLang(locale, persist);
    pendingChange = { locale, task };
    const clear = () => {
      if (pendingChange?.task === task) pendingChange = undefined;
    };
    void task.then(clear, clear);
    return task;
  }

  const t = createTranslate((id, source) => translate(id, source));

  const runtime: I18nRuntime = {
    get ready() {
      return ready;
    },
    t,
    translate,
    refreshLang() {
      activeRevision++;
      const locale = langLoadState.targetLang ?? currentLang;
      if (
        langLoadState.status === 'loading' &&
        pendingChange?.locale === locale
      )
        return pendingChange.task;
      return startChange(locale, false);
    },
    setLang(value) {
      return startChange(value, true);
    },
    getLang() {
      return currentLang;
    },
    getLangs() {
      return locales.map((locale) => ({ ...locale }));
    },
    getLangLoadState() {
      return langLoadState;
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    registerModule,
    replaceModule,
    unregisterModule(moduleId) {
      if (!modules.has(moduleId)) return;
      const nextModules = new Map(modules);
      nextModules.delete(moduleId);
      rebuild(nextModules);
      notify();
    },
    replaceLocale(locale, messages) {
      if (!localeValues.has(locale) || locale === options.sourceLang) {
        throw new RangeError(
          diagnosticMessage(
            `[ai-i18n] 不支持目标 locale“${locale}”。`,
            `[ai-i18n] unsupported target locale "${locale}".`,
          ),
        );
      }
      validateLocaleMessages(locale, messages);
      localeUpdateVersions.set(
        locale,
        (localeUpdateVersions.get(locale) ?? 0) + 1,
      );
      if (!loadedLocales.has(locale)) {
        // HMR 不主动加载 locale；首次真正请求时用更新后的数据覆盖预取缓存。
        pendingLocaleUpdates.set(locale, messages);
        return false;
      }
      loadedLocales.set(locale, messages);
      rebuild(modules);
      if (currentLang === locale) notify();
      return true;
    },
  };

  if (lazy && initialLang !== options.sourceLang) {
    // 默认目标语言异步加载；失败时保持同步可用的 source fallback。
    ready = startChange(initialLang, false).catch((error: unknown) => {
      const state = runtime.getLangLoadState();
      if (
        state.status !== 'error' ||
        state.targetLang !== initialLang ||
        state.error !== error
      ) {
        return;
      }
      console.warn(
        diagnosticMessage(
          `[ai-i18n] 初始语言“${initialLang}”加载失败，继续使用源语言“${options.sourceLang}”。`,
          `[ai-i18n] Failed to load initial locale "${initialLang}"; continuing with source locale "${options.sourceLang}".`,
        ),
        error,
      );
    });
  }
  return runtime;
}

const idleLangLoadState: LangLoadState = Object.freeze({
  status: 'idle',
  targetLang: null,
  error: null,
});
