import {
  localeFromResolvedId,
  localeFromResolvedWrapperId,
  localeModuleCode,
  localeModuleWrapperCode,
} from './loading.js';
import type { ProjectState } from '../state/project-state.js';

export function loadLocaleModule(
  id: string,
  project: ProjectState,
): string | undefined {
  const wrapper = localeFromResolvedWrapperId(id);
  if (wrapper) return localeModuleWrapperCode(wrapper);
  const locale = localeFromResolvedId(id);
  if (locale) return localeModuleCode(project.localeMessages(locale));
}
