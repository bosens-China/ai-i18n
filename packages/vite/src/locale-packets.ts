import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import type { LocaleMessages } from '@ai-i18n/core';
import { localePacketUrl } from './locale-packet-path.js';

export interface LocalePacketsPlan {
  groups: Record<string, Record<string, string[]>>;
  hashes?: Record<string, Record<string, string>>;
}

/** 每个资源只有一个在途请求；加载失败允许重试。切换语言复用已经激活的模块集合。 */
export function createLocalePackets(plan: LocalePacketsPlan, base: string) {
  const { groups: groupPlan, hashes } = plan;
  const active = new Set(['']);
  const packets = new Map<string, Promise<LocaleMessages>>();
  const cache = new Map<
    string,
    { signature: string; messages: LocaleMessages }
  >();
  function packet(locale: string, group: string) {
    const localeHashes =
      hashes && Object.hasOwn(hashes, locale) ? hashes[locale] : undefined;
    const hash =
      localeHashes && Object.hasOwn(localeHashes, group)
        ? localeHashes[group]
        : undefined;
    const url = `${base}${localePacketUrl(locale, group, hash)}`;
    const existing = packets.get(url);
    if (existing) return existing;
    const pending = fetch(url)
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            diagnosticMessage(
              `[ai-i18n] 加载译文失败 ${response.status}：${url}`,
              `[ai-i18n] Failed to load translations (${response.status}): ${url}`,
            ),
          );
        return (await response.json()) as LocaleMessages;
      })
      .catch((error: unknown) => {
        packets.delete(url);
        throw error;
      });
    packets.set(url, pending);
    return pending;
  }
  return {
    activate(id: string) {
      if (
        active.has(id) ||
        !Object.values(groupPlan).some((groups) => Object.hasOwn(groups, id))
      )
        return false;
      active.add(id);
      return true;
    },
    load(locale: string) {
      const groups = new Set(['common']);
      const byFile = Object.hasOwn(groupPlan, locale)
        ? groupPlan[locale]
        : undefined;
      for (const file of active)
        if (byFile && Object.hasOwn(byFile, file))
          for (const group of byFile[file]!) groups.add(group);
      const signature = JSON.stringify([...groups]);
      const current = cache.get(locale);
      if (current?.signature === signature) return current.messages;
      return Promise.all(
        [...groups].map((group) => packet(locale, group)),
      ).then((values) => {
        const messages = Object.assign(
          Object.create(null),
          ...values,
        ) as LocaleMessages;
        cache.set(locale, { signature, messages });
        return messages;
      });
    },
  };
}
