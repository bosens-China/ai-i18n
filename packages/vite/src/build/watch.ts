import type { FileStore } from '../store/file-store.js';
import type { ProjectState } from '../state/project-state.js';

interface BuildWatchDependencies {
  sourcePattern: RegExp;
  ready: () => Promise<void>;
  state: () => ProjectState;
  store: () => FileStore;
}

export function createBuildWatchState(dependencies: BuildWatchDependencies) {
  const deletedSources = new Set<string>();
  let fullyReconciled = false;

  return {
    async watchChange(
      file: string,
      event: 'create' | 'update' | 'delete',
    ): Promise<void> {
      await dependencies.ready();
      if (dependencies.store().manages(file)) return;
      if (event === 'delete' && dependencies.sourcePattern.test(file)) {
        deletedSources.add(file);
      }
    },

    async buildStart(watchMode: boolean): Promise<void> {
      await dependencies.ready();
      fullyReconciled = false;
      const project = dependencies.state();
      if (!watchMode) {
        project.reset();
        return;
      }

      const deleted = [...deletedSources];
      deletedSources.clear();
      if (!deleted.length) return;

      for (const file of deleted) project.remove(file);
    },

    async reconcile(
      moduleIds: Iterable<string>,
      complete = false,
    ): Promise<void> {
      const project = dependencies.state();
      const removed = project.retain(moduleIds);
      if (!removed.length && (!complete || fullyReconciled)) return;
      // Watch 状态可以跨轮次复用，但活动模块必须以当前 Vite 图为准。
      if (complete) fullyReconciled = true;
    },
  };
}
