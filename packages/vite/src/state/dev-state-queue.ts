export type DevStateTaskRunner = <T>(
  task: () => T | PromiseLike<T>,
) => Promise<T>;

/** Analyzer 内存状态的异步操作按序执行。 */
export function createDevStateQueue(): DevStateTaskRunner {
  let tail: Promise<void> = Promise.resolve();
  return (task) => {
    const result = tail.then(task);
    tail = result.then(
      () => undefined,
      () => undefined,
    );
    return result;
  };
}
