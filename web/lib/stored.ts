/** A value kept in browser storage, for useSyncExternalStore. */
export function createStored<T>(
  key: string,
  storage: () => Storage,
  parse: (raw: string | null) => T,
) {
  const listeners = new Set<() => void>();
  let current: T | undefined;

  function read(): T {
    if (current === undefined) {
      try {
        current = parse(storage().getItem(key));
      } catch {
        current = parse(null); // storage is blocked, so the value lives until the page closes
      }
    }
    return current;
  }

  function write(value: T) {
    current = value;
    try {
      storage().setItem(key, JSON.stringify(value));
    } catch {
      // see read()
    }
    listeners.forEach((listener) => listener());
  }

  function subscribe(listener: () => void) {
    const fromOtherTab = (event: StorageEvent) => {
      if (event.storageArea !== storage() || (event.key !== key && event.key !== null)) return;
      current = undefined;
      listener();
    };
    listeners.add(listener);
    window.addEventListener("storage", fromOtherTab);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", fromOtherTab);
    };
  }

  return { read, write, subscribe };
}
