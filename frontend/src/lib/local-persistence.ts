export type PagePersistenceStatus = 'saving' | 'saved' | 'error';

interface Write {
  pageId: string;
  key: string;
  run: () => Promise<unknown>;
  failed: boolean;
  timer?: ReturnType<typeof setTimeout>;
}
const writes = new Map<string, Write>();
const running = new Map<string, Promise<unknown>>();
const listeners = new Map<string, Set<() => void>>();
const writeId = (pageId: string, key: string) => `${pageId}:${key}`;
function notify(pageId: string) { listeners.get(pageId)?.forEach(fn => fn()); }

export function getPagePersistenceStatus(pageId: string): PagePersistenceStatus {
  const pending = [...writes.values()].filter(write => write.pageId === pageId);
  return pending.some(write => write.failed) ? 'error' : pending.length ? 'saving' : 'saved';
}

export function onPagePersistenceChange(pageId: string, listener: () => void) {
  const group = listeners.get(pageId) ?? new Set();
  group.add(listener); listeners.set(pageId, group);
  return () => { group.delete(listener); if (!group.size) listeners.delete(pageId); };
}

async function execute(write: Write) {
  const id = writeId(write.pageId, write.key);
  if (write.timer) clearTimeout(write.timer);
  write.timer = undefined; write.failed = false; notify(write.pageId);
  // Serialize writes for the same value so a slow older write cannot overwrite newer work.
  const operation = (running.get(id) ?? Promise.resolve()).catch(() => {}).then(write.run);
  running.set(id, operation);
  try {
    const result = await operation;
    if (writes.get(id) === write) writes.delete(id);
    return result;
  } catch (error) {
    if (writes.get(id) === write) write.failed = true;
    throw error;
  } finally {
    if (running.get(id) === operation) running.delete(id);
    notify(write.pageId);
  }
}

export function trackLocalWrite<T>(pageId: string, key: string, run: () => Promise<T>): Promise<T> {
  const id = writeId(pageId, key);
  const previous = writes.get(id);
  if (previous?.timer) clearTimeout(previous.timer);
  const write: Write = { pageId, key, run, failed: false };
  writes.set(id, write); notify(pageId);
  return execute(write) as Promise<T>;
}

export function scheduleLocalWrite(pageId: string, key: string, run: () => Promise<unknown>, delay: number) {
  const id = writeId(pageId, key);
  const previous = writes.get(id);
  if (previous?.timer) clearTimeout(previous.timer);
  const write: Write = { pageId, key, run, failed: false };
  writes.set(id, write);
  write.timer = setTimeout(() => { void execute(write).catch(() => {}); }, delay);
  notify(pageId);
}

export async function flushLocalWrites(pageId: string) {
  // Recheck after completion: a scheduled editor write may enqueue a metadata write.
  while (true) {
    const pending = [...writes.values()].filter(write => write.pageId === pageId);
    if (!pending.length) return;
    const results = await Promise.allSettled(pending.map(write => {
      const active = running.get(writeId(pageId, write.key));
      return active && !write.timer && !write.failed ? active : execute(write);
    }));
    const failure = results.find((result): result is PromiseRejectedResult => result.status === 'rejected');
    if (failure) throw failure.reason;
  }
}
