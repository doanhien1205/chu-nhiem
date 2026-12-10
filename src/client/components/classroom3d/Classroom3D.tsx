/**
 * Mô phỏng lớp học 3D. Thành phần này nhẹ (không import three.js): cảnh Three.js thật (`Scene3D`) được nạp trễ
 * thành chunk riêng qua React.lazy. Không có WebGL hoặc cảnh 3D lỗi → rơi về sơ đồ 2D (`Classroom2D`) kèm thông báo.
 */
import { Component, lazy, Suspense, useState, type ErrorInfo, type ReactNode } from 'react';
import { MousePointerClick } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Callout } from '../ui/Callout';
import { LoadingBlock } from '../ui/Spinner';
import { Classroom2D } from './Classroom2D';
import { hasWebGL, type Classroom3DProps } from './types';

const Scene3D = lazy(() => import('./Scene3D'));

class SceneErrorBoundary extends Component<{ onError: (e: Error) => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };
  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }
  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.warn('Lớp học 3D gặp lỗi, chuyển sang sơ đồ 2D:', error, info.componentStack);
    this.props.onError(error);
  }
  override render(): ReactNode {
    return this.state.failed ? null : this.props.children;
  }
}

function Legend() {
  const item = (color: string, label: string, ring = true) => (
    <span className="inline-flex items-center gap-1">
      <span className={cn('inline-block size-2.5 rounded-full', ring && 'ring-2 ring-offset-0')} style={{ background: ring ? 'transparent' : color, boxShadow: ring ? `inset 0 0 0 2px ${color}` : undefined }} />
      {label}
    </span>
  );
  return (
    <div className="pointer-events-none absolute bottom-2 left-2 hidden flex-wrap gap-x-3 gap-y-1 rounded-md bg-white/80 px-2 py-1 text-[11px] text-slate-700 shadow-xs backdrop-blur-sm sm:flex">
      {item('#8a93a5', 'Vắng có phép')}
      {item('#f97316', 'Vắng không phép')}
      {item('#ef4444', 'Nguy cơ cao')}
      {item('#f59e0b', 'Cảnh báo')}
      {item('#22c55e', 'Đã check-in', false)}
    </div>
  );
}

export function Classroom3D(props: Classroom3DProps) {
  const { className, height = 520, mode } = props;
  const [webgl] = useState(() => hasWebGL());
  const [failed, setFailed] = useState(false);

  if (!webgl || failed) {
    return (
      <div className={cn('space-y-2', className)}>
        <Callout tone="warning" compact title={webgl ? 'Không hiển thị được lớp học 3D' : 'Trình duyệt không hỗ trợ WebGL'}>
          Đang hiển thị sơ đồ 2D thay thế.
        </Callout>
        <Classroom2D {...props} className={undefined} />
      </div>
    );
  }

  return (
    <div className={cn('relative overflow-hidden rounded-xl border border-border bg-[#e9f0fb]', className)} style={{ height }}>
      <SceneErrorBoundary onError={() => setFailed(true)}>
        <Suspense
          fallback={
            <LoadingBlock label="Đang dựng lớp học 3D…" className="h-full" />
          }
        >
          <Scene3D {...props} />
        </Suspense>
      </SceneErrorBoundary>
      <div className="pointer-events-none absolute top-2 right-2 inline-flex items-center gap-1 rounded-md bg-white/80 px-2 py-1 text-[11px] text-slate-600 shadow-xs backdrop-blur-sm">
        <MousePointerClick className="size-3" aria-hidden="true" />
        Kéo để xoay · cuộn để phóng to{props.onSelectSeat ? ' · bấm chỗ để xem' : ''}
      </div>
      {mode === 'teacher' && <Legend />}
    </div>
  );
}

export default Classroom3D;
