/**
 * Thao tác chỗ ngồi gọi API ngay, cập nhật lạc quan danh sách sơ đồ trong cache (setQueryData) và báo toast.
 * Lỗi → khôi phục dữ liệu cũ + làm mới từ máy chủ.
 */
import { useQueryClient } from '@tanstack/react-query';
import type { Seat, SeatingLayout } from '../../../shared/types';
import { useAssignSeat, useSaveSeatingLayout, useSwapSeats } from '../../api/hooks';
import { errorMessage } from '../../api/http';
import { keys } from '../../api/keys';
import { useToast } from '../../components/ui/Toast';
import { applyAssign, applySwap, seatsBody } from './common';

export function useSeatActions(classId: number, layout: SeatingLayout | undefined, nameOf: (id: number) => string) {
  const qc = useQueryClient();
  const toast = useToast();
  const assignM = useAssignSeat(classId);
  const swapM = useSwapSeats(classId);
  const saveM = useSaveSeatingLayout(classId);
  const listKey = keys.seatingLayouts(classId);

  const optimistic = (next: SeatingLayout): (() => void) => {
    const prev = qc.getQueryData<SeatingLayout[]>(listKey);
    void qc.cancelQueries({ queryKey: listKey });
    if (prev) qc.setQueryData<SeatingLayout[]>(listKey, prev.map((l) => (l.id === next.id ? next : l)));
    return () => {
      if (prev) qc.setQueryData(listKey, prev);
    };
  };

  const seatOf = (id: string): Seat | undefined => layout?.seats.find((s) => s.id === id);

  const assign = async (seatId: string, studentId: number | null, okMessage?: string): Promise<boolean> => {
    if (!layout) return false;
    const rollback = optimistic(applyAssign(layout, seatId, studentId));
    try {
      await assignM.mutateAsync({ id: layout.id, body: { seatId, studentId } });
      const prevStudent = seatOf(seatId)?.studentId ?? null;
      toast.success(okMessage ?? (studentId === null ? `Đã bỏ ${prevStudent ? nameOf(prevStudent) : 'học sinh'} khỏi chỗ ${seatId}` : `Đã xếp ${nameOf(studentId)} vào chỗ ${seatId}`));
      return true;
    } catch (e) {
      rollback();
      toast.error('Không đổi được chỗ', { description: errorMessage(e) });
      return false;
    }
  };

  const swap = async (seatA: string, seatB: string): Promise<boolean> => {
    if (!layout || seatA === seatB) return false;
    const a = seatOf(seatA)?.studentId ?? null;
    const b = seatOf(seatB)?.studentId ?? null;
    const rollback = optimistic(applySwap(layout, seatA, seatB));
    try {
      await swapM.mutateAsync({ id: layout.id, body: { seatA, seatB } });
      if (a !== null && b !== null) toast.success(`Đã đổi chỗ ${nameOf(a)} với ${nameOf(b)}`);
      else if (a !== null || b !== null) toast.success(`Đã chuyển ${nameOf((a ?? b) as number)} sang chỗ ${a !== null ? seatB : seatA}`);
      return true;
    } catch (e) {
      rollback();
      toast.error('Không đổi được chỗ', { description: errorMessage(e) });
      return false;
    }
  };

  const saveSeats = async (seats: Seat[], okMessage: string): Promise<boolean> => {
    if (!layout) return false;
    const rollback = optimistic({ ...layout, seats });
    try {
      await saveM.mutateAsync({ id: layout.id, body: { seats: seatsBody(seats) } });
      toast.success(okMessage);
      return true;
    } catch (e) {
      rollback();
      toast.error('Không lưu được sơ đồ', { description: errorMessage(e) });
      return false;
    }
  };

  return { assign, swap, saveSeats, pending: assignM.isPending || swapM.isPending || saveM.isPending };
}

export type SeatActions = ReturnType<typeof useSeatActions>;
