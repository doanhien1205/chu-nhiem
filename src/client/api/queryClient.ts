import { QueryClient } from '@tanstack/react-query';
import { ApiClientError } from './http';

/** Không thử lại với lỗi 4xx (dữ liệu sai, chưa đăng nhập, không tìm thấy) – chỉ thử lại 1 lần với lỗi mạng/5xx. */
function shouldRetry(failureCount: number, error: unknown): boolean {
  if (error instanceof ApiClientError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 1;
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
      mutations: {
        retry: 0,
      },
    },
  });
}

export const queryClient = createQueryClient();
