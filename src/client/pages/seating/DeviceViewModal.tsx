/**
 * Xem thiết bị: camera → phát luồng (HLS qua hls.js / Safari gốc, MJPEG qua <img>, iframe có sandbox, RTSP chỉ ghi chú);
 * cảm biến → biểu đồ đường SVG + bảng số liệu gần nhất.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type HlsType from 'hls.js';
import type { ClassDevice, DeviceReading } from '../../../shared/types';
import { DEVICE_KIND_LABEL, STREAM_TYPE_LABEL } from '../../../shared/labels';
import { useDeviceReadings } from '../../api/hooks';
import { Badge } from '../../components/ui/Badge';
import { Callout, ErrorState } from '../../components/ui/Callout';
import { Modal } from '../../components/ui/Modal';
import { Select } from '../../components/ui/Select';
import { SkeletonText } from '../../components/ui/Skeleton';
import { Table, Tbody, Td, Th, Thead, Tr } from '../../components/ui/Table';
import { formatDate, formatDateTime } from '../../lib/format';
import { formatMetric, metricLabel, METRIC_UNIT } from './metrics';

function HlsVideo({ url }: { url: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    let hls: HlsType | null = null;
    let cancelled = false;
    setError(null);
    void import('hls.js')
      .then(({ default: Hls }) => {
        if (cancelled) return;
        if (Hls.isSupported()) {
          hls = new Hls({ lowLatencyMode: true });
          hls.on(Hls.Events.ERROR, (_evt, data) => {
            if (data.fatal) setError('Không phát được luồng HLS (kiểm tra địa chỉ, CORS hoặc camera đang tắt).');
          });
          hls.loadSource(url);
          hls.attachMedia(video);
        } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
          video.src = url; // Safari phát HLS gốc
        } else {
          setError('Trình duyệt không hỗ trợ phát HLS.');
        }
      })
      .catch(() => setError('Không tải được trình phát HLS.'));
    return () => {
      cancelled = true;
      hls?.destroy();
      video.removeAttribute('src');
      video.load();
    };
  }, [url]);
  return (
    <div className="space-y-2">
      <video ref={ref} className="aspect-video w-full rounded-lg bg-black" controls autoPlay muted playsInline />
      {error && (
        <Callout tone="danger" compact>
          {error}
        </Callout>
      )}
    </div>
  );
}

function CameraStream({ device }: { device: ClassDevice }) {
  const [imgError, setImgError] = useState(false);
  if (!device.streamUrl || device.streamType === '') {
    return (
      <Callout tone="neutral" compact>
        Thiết bị chưa cấu hình luồng video. Sửa thiết bị để nhập địa chỉ luồng.
      </Callout>
    );
  }
  switch (device.streamType) {
    case 'hls':
      return <HlsVideo url={device.streamUrl} />;
    case 'mjpeg':
      return imgError ? (
        <Callout tone="danger" compact>
          Không tải được luồng MJPEG.
        </Callout>
      ) : (
        <img src={device.streamUrl} alt={`Luồng camera ${device.name}`} className="aspect-video w-full rounded-lg bg-black object-contain" onError={() => setImgError(true)} />
      );
    case 'iframe':
      return (
        <iframe
          src={device.streamUrl}
          title={`Camera ${device.name}`}
          className="aspect-video w-full rounded-lg border border-border bg-black"
          sandbox="allow-scripts allow-same-origin"
          referrerPolicy="no-referrer"
          allow="autoplay; fullscreen"
        />
      );
    case 'rtsp':
      return (
        <Callout tone="info" compact title="Luồng RTSP không xem trực tiếp được trên trình duyệt">
          Dùng phần mềm như VLC để mở <code className="break-all">{device.streamUrl}</code>, hoặc chuyển đổi sang HLS (vd qua MediaMTX/go2rtc) rồi cập nhật kiểu luồng.
        </Callout>
      );
    case 'webrtc':
    default:
      return (
        <Callout tone="info" compact>
          Kiểu luồng {STREAM_TYPE_LABEL[device.streamType]} chưa hỗ trợ xem trực tiếp.{' '}
          <a href={device.streamUrl} target="_blank" rel="noreferrer noopener">
            Mở trong thẻ mới
          </a>
          .
        </Callout>
      );
  }
}

/** Biểu đồ đường nhỏ bằng SVG thuần (cũ → mới, trái → phải) */
function LineChart({ points, unit }: { points: ReadonlyArray<{ at: string; v: number }>; unit: string }) {
  const W = 560;
  const H = 160;
  const P = { l: 40, r: 10, t: 10, b: 22 };
  if (points.length < 2) return <p className="text-sm text-fg-muted">Cần ít nhất 2 số liệu để vẽ biểu đồ.</p>;
  const vs = points.map((p) => p.v);
  let min = Math.min(...vs);
  let max = Math.max(...vs);
  if (min === max) {
    min -= 1;
    max += 1;
  }
  const t0 = new Date(points[0]!.at).getTime();
  const t1 = new Date(points[points.length - 1]!.at).getTime();
  const span = Math.max(1, t1 - t0);
  const x = (at: string) => P.l + ((new Date(at).getTime() - t0) / span) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - min) / (max - min)) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${x(p.at).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const fmt = (v: number) => new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 }).format(v);
  const last = points[points.length - 1]!;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full text-fg-muted" role="img" aria-label={`Biểu đồ từ ${fmt(min)} đến ${fmt(max)} ${unit}`}>
      {[min, (min + max) / 2, max].map((v) => (
        <g key={v}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="currentColor" strokeOpacity={0.15} />
          <text x={P.l - 6} y={y(v) + 4} textAnchor="end" fontSize={11} fill="currentColor">
            {fmt(v)}
          </text>
        </g>
      ))}
      <text x={P.l} y={H - 6} fontSize={11} fill="currentColor">
        {formatDateTime(points[0]!.at)}
      </text>
      <text x={W - P.r} y={H - 6} fontSize={11} textAnchor="end" fill="currentColor">
        {formatDateTime(last.at)}
      </text>
      <path d={d} fill="none" stroke="#1f4fd6" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(last.at)} cy={y(last.v)} r={3.5} fill="#1f4fd6" />
    </svg>
  );
}

function Readings({ device }: { device: ClassDevice }) {
  const q = useDeviceReadings(device.id, { limit: 120 }, { refetchInterval: 30_000 });
  const readings: DeviceReading[] = useMemo(() => q.data ?? [], [q.data]);
  const numericKeys = useMemo(() => {
    const set = new Set<string>();
    for (const r of readings) for (const [k, v] of Object.entries(r.metrics)) if (typeof v === 'number') set.add(k);
    return [...set];
  }, [readings]);
  const allKeys = useMemo(() => [...new Set(readings.flatMap((r) => Object.keys(r.metrics)))], [readings]);
  const [metric, setMetric] = useState<string>('');
  const current = numericKeys.includes(metric) ? metric : (numericKeys[0] ?? '');
  const points = useMemo(
    () =>
      readings
        .filter((r) => typeof r.metrics[current] === 'number')
        .map((r) => ({ at: r.at, v: r.metrics[current] as number }))
        .reverse(),
    [readings, current],
  );

  if (q.isPending) return <SkeletonText lines={4} />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => void q.refetch()} compact />;
  if (readings.length === 0) return <p className="text-sm text-fg-muted">Thiết bị chưa gửi số liệu nào.</p>;

  return (
    <div className="space-y-3">
      {numericKeys.length > 0 && (
        <div className="space-y-2">
          <Select
            label="Chỉ số"
            size="sm"
            inline
            options={numericKeys.map((k) => ({ value: k, label: metricLabel(k) }))}
            value={current}
            onValueChange={(v) => setMetric(v)}
          />
          <LineChart points={points} unit={METRIC_UNIT[current] ?? ''} />
        </div>
      )}
      <Table dense wrapperClassName="max-h-64">
        <Thead>
          <tr>
            <Th>Thời điểm</Th>
            {allKeys.map((k) => (
              <Th key={k} numeric>
                {metricLabel(k)}
              </Th>
            ))}
          </tr>
        </Thead>
        <Tbody>
          {readings.slice(0, 30).map((r) => (
            <Tr key={r.id}>
              <Td nowrap>{formatDate(r.at, 'dd/MM HH:mm:ss')}</Td>
              {allKeys.map((k) => (
                <Td key={k} numeric>
                  {r.metrics[k] === undefined ? '' : formatMetric(k, r.metrics[k])}
                </Td>
              ))}
            </Tr>
          ))}
        </Tbody>
      </Table>
    </div>
  );
}

export function DeviceViewModal({ device, onClose }: { device: ClassDevice | null; onClose: () => void }) {
  if (!device) return null;
  const isCamera = device.kind === 'camera' || (device.kind === 'other' && device.streamType !== '');
  return (
    <Modal open onClose={onClose} size="xl" title={device.name} description={`${DEVICE_KIND_LABEL[device.kind]} · ${device.lastSeenAt ? `gửi dữ liệu lần cuối ${formatDateTime(device.lastSeenAt)}` : 'chưa từng gửi dữ liệu'}`}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-1.5">
          <Badge tone={device.isActive ? 'success' : 'neutral'} dot>
            {device.isActive ? 'Đang hoạt động' : 'Đang tắt'}
          </Badge>
          <Badge>Mã: {device.tokenMasked}</Badge>
          <Badge>
            Vị trí x {device.position.x}, y {device.position.y}, z {device.position.z}, {device.position.ry}°
          </Badge>
        </div>
        {isCamera && <CameraStream device={device} />}
        {!isCamera && <Readings device={device} />}
        {device.kind === 'rfid' && <p className="text-xs text-fg-muted">Lượt quẹt thẻ được ghi vào thẻ "Check-in hôm nay".</p>}
        {device.note && <p className="text-sm text-fg-muted">Ghi chú: {device.note}</p>}
      </div>
    </Modal>
  );
}
