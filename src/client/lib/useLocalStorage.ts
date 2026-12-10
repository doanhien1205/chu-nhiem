import { useCallback, useEffect, useRef, useState } from 'react';

type Setter<T> = (value: T | ((prev: T) => T)) => void;

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/**
 * State đồng bộ với localStorage (JSON). An toàn khi storage bị chặn (private mode):
 * chỉ giữ trong bộ nhớ. Đồng bộ giữa các tab qua sự kiện `storage`.
 */
export function useLocalStorage<T>(key: string, initialValue: T | (() => T)): [T, Setter<T>, () => void] {
  const initialRef = useRef(initialValue);
  const [value, setValue] = useState<T>(() => {
    const init = initialRef.current;
    const fallback = typeof init === 'function' ? (init as () => T)() : init;
    return readStorage(key, fallback);
  });

  const set = useCallback<Setter<T>>(
    (next) => {
      setValue((prev) => {
        const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
        try {
          window.localStorage.setItem(key, JSON.stringify(resolved));
        } catch {
          /* bỏ qua – storage không khả dụng */
        }
        return resolved;
      });
    },
    [key],
  );

  const remove = useCallback(() => {
    try {
      window.localStorage.removeItem(key);
    } catch {
      /* bỏ qua */
    }
    const init = initialRef.current;
    setValue(typeof init === 'function' ? (init as () => T)() : init);
  }, [key]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.storageArea !== window.localStorage || e.key !== key) return;
      const init = initialRef.current;
      const fallback = typeof init === 'function' ? (init as () => T)() : init;
      setValue(readStorage(key, fallback));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [key]);

  return [value, set, remove];
}
