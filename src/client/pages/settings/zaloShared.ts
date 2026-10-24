import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { ZaloStatus } from '../../../shared/types';
import { keys } from '../../api/keys';

/** Ghi trạng thái Zalo mới vào cache và làm mới các truy vấn liên quan (status, followers, settings). */
export function useApplyZaloStatus(): (s: ZaloStatus) => Promise<unknown> {
  const qc = useQueryClient();
  return useCallback(
    (s: ZaloStatus) => {
      qc.setQueryData(keys.zaloStatus(), s);
      return Promise.all([qc.invalidateQueries({ queryKey: keys.zalo() }), qc.invalidateQueries({ queryKey: keys.settings() })]);
    },
    [qc],
  );
}

/** Token còn hạn? (null = không biết hạn) */
export function tokenExpired(expiresAt: string | null): boolean | null {
  if (!expiresAt) return null;
  const t = new Date(expiresAt).getTime();
  return Number.isFinite(t) ? t < Date.now() : null;
}
