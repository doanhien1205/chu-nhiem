import { useCallback, useEffect, useRef, useState } from 'react';

/** Trả về giá trị sau khi ngừng thay đổi `delay` ms (mặc định 300). */
export function useDebounce<T>(value: T, delay = 300): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/**
 * Hàm gọi trễ: chỉ thực thi lần gọi cuối cùng sau `delay` ms.
 * Luôn dùng phiên bản callback mới nhất; huỷ khi unmount.
 */
export function useDebouncedCallback<A extends unknown[]>(
  callback: (...args: A) => void,
  delay = 300,
): ((...args: A) => void) & { cancel: () => void; flush: () => void } {
  const cbRef = useRef(callback);
  const timer = useRef<number | null>(null);
  const pending = useRef<A | null>(null);

  useEffect(() => {
    cbRef.current = callback;
  }, [callback]);

  const cancel = useCallback(() => {
    if (timer.current !== null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
    pending.current = null;
  }, []);

  const flush = useCallback(() => {
    if (timer.current !== null && pending.current) {
      const args = pending.current;
      cancel();
      cbRef.current(...args);
    }
  }, [cancel]);

  useEffect(() => cancel, [cancel]);

  const debounced = useCallback(
    (...args: A) => {
      pending.current = args;
      if (timer.current !== null) window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        timer.current = null;
        const a = pending.current;
        pending.current = null;
        if (a) cbRef.current(...a);
      }, delay);
    },
    [delay],
  );

  return Object.assign(debounced, { cancel, flush });
}
