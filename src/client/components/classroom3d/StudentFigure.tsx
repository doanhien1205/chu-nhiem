/**
 * Một chỗ ngồi trong cảnh 3D: ghế, nhân vật học sinh low-poly ngồi trên ghế, vòng trạng thái dưới sàn,
 * nhãn tên / biểu tượng (drei Html) và tooltip khi rê chuột. Bấm vào chỗ → chọn/bỏ chọn.
 */
import { memo, useRef, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import type * as THREE from 'three';
import type { Gender } from '../../../shared/types';
import { C3D } from './colors';
import { CHAIR_SEAT_HEIGHT } from './layout';
import { GEO, mat, ringMat } from './resources';
import { isAbsent, occupantShortLabel, occupantTooltip } from './status';
import type { Occupant } from './types';

const shirtColor = (g: Gender | undefined): string => (g === 'nu' ? C3D.shirtFemale : g === 'nam' ? C3D.shirtMale : C3D.shirtOther);

function Figure({ occupant }: { occupant: Occupant }) {
  const ref = useRef<THREE.Group>(null);
  const muted = Boolean(occupant.muted);
  const bob = Boolean(occupant.highlighted);
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    if (bob) {
      g.position.y = Math.abs(Math.sin(state.clock.elapsedTime * 3)) * 0.06;
      state.invalidate();
    } else if (g.position.y !== 0) {
      g.position.y = 0;
    }
  });
  const shirt = mat(muted ? C3D.muted : shirtColor(occupant.gender));
  const skin = mat(muted ? '#dfe3ea' : C3D.skin);
  const hair = mat(muted ? C3D.mutedDark : occupant.gender === 'nu' ? C3D.hairFemale : C3D.hair, { side: 2 });
  const trousers = mat(muted ? C3D.mutedDark : C3D.trousers);
  const y = CHAIR_SEAT_HEIGHT;
  return (
    <group ref={ref} dispose={null}>
      {/* đùi + cẳng chân */}
      <mesh geometry={GEO.thigh} material={trousers} position={[-0.08, y + 0.08, -0.1]} castShadow />
      <mesh geometry={GEO.thigh} material={trousers} position={[0.08, y + 0.08, -0.1]} castShadow />
      <mesh geometry={GEO.shin} material={trousers} position={[-0.08, y - 0.17, -0.28]} castShadow />
      <mesh geometry={GEO.shin} material={trousers} position={[0.08, y - 0.17, -0.28]} castShadow />
      {/* thân + tay đặt lên bàn */}
      <mesh geometry={GEO.torso} material={shirt} position={[0, y + 0.37, 0.04]} castShadow />
      <mesh geometry={GEO.arm} material={shirt} position={[-0.19, y + 0.36, -0.1]} rotation={[1.0, 0, 0.08]} castShadow />
      <mesh geometry={GEO.arm} material={shirt} position={[0.19, y + 0.36, -0.1]} rotation={[1.0, 0, -0.08]} castShadow />
      {/* đầu + tóc */}
      <mesh geometry={GEO.head} material={skin} position={[0, y + 0.73, 0.02]} castShadow />
      <mesh geometry={GEO.hairCap} material={hair} position={[0, y + 0.745, 0.035]} rotation={[0.25, 0, 0]} />
      {occupant.gender === 'nu' && <mesh geometry={GEO.ponytail} material={hair} position={[0, y + 0.66, 0.15]} />}
    </group>
  );
}

export interface SeatNodeProps {
  seatId: string;
  x: number;
  z: number;
  occupant: Occupant | undefined;
  mode: 'teacher' | 'parent';
  selected: boolean;
  hovered: boolean;
  showLabels: boolean;
  interactive: boolean;
  onSelect: (seatId: string) => void;
  onHover: (seatId: string | null) => void;
  /** phần tử DOM chứa nhãn Html (do Scene3D sở hữu, React không quản lý con của nó) */
  labelRoot: RefObject<HTMLElement>;
}

function SeatNodeImpl({ seatId, x, z, occupant, mode, selected, hovered, showLabels, interactive, onSelect, onHover, labelRoot }: SeatNodeProps) {
  const absent = isAbsent(occupant);
  const present = occupant !== undefined && !absent;
  const chair = mat(absent ? C3D.chairMuted : C3D.chair, absent ? { opacity: 0.45 } : {});

  let ring: string | null = null;
  if (occupant?.status === 'absent_excused') ring = C3D.absentExcused;
  else if (occupant?.status === 'absent_unexcused') ring = C3D.absentUnexcused;
  else if (occupant?.alert === 'danger') ring = C3D.danger;
  else if (occupant?.alert === 'warning') ring = C3D.warning;

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return; // vừa kéo xoay camera
    onSelect(seatId);
  };
  const onOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    onHover(seatId);
  };
  const onOut = () => onHover(null);
  const icons = occupant && !absent ? [occupant.checkedIn ? '✓' : null, occupant.birthday ? '🎂' : null].filter((v): v is string => v !== null) : [];
  const showName = showLabels && occupant !== undefined;

  return (
    <group position={[x, 0, z]} dispose={null}>
      {/* vùng bấm vô hình bao chỗ ngồi */}
      {interactive && (
        <mesh geometry={GEO.hit} position={[0, 0.7, -0.05]} onClick={onClick} onPointerOver={onOver} onPointerOut={onOut} visible={false} />
      )}
      {/* ghế */}
      <mesh geometry={GEO.chairSeat} material={chair} position={[0, CHAIR_SEAT_HEIGHT, 0]} castShadow receiveShadow />
      <mesh geometry={GEO.chairBack} material={chair} position={[0, CHAIR_SEAT_HEIGHT + 0.2, 0.18]} castShadow />

      {ring && <mesh geometry={GEO.ring} material={ringMat(ring)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.012, 0]} />}
      {occupant?.highlighted && <mesh geometry={GEO.ringOuter} material={ringMat(C3D.brand, 0.95)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.013, 0]} />}
      {selected && <mesh geometry={GEO.ringSelected} material={ringMat('#38bdf8', 1)} rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.014, 0]} />}
      {(selected || hovered) && interactive && (
        <mesh geometry={GEO.chairSeat} material={mat('#38bdf8', { opacity: 0.35, emissive: 0.6 })} position={[0, CHAIR_SEAT_HEIGHT + 0.03, 0]} scale={[1.15, 1.6, 1.15]} />
      )}

      {present && occupant && <Figure occupant={occupant} />}

      {(showName || icons.length > 0) && occupant && (
        <Html center distanceFactor={10} position={[0, present ? 1.45 : 0.85, 0]} zIndexRange={[20, 0]} portal={labelRoot} pointerEvents="none" style={{ pointerEvents: 'none' }}>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2, userSelect: 'none', whiteSpace: 'nowrap' }}>
            {icons.length > 0 && (
              <div style={{ display: 'flex', gap: 2 }}>
                {icons.map((ic) => (
                  <span
                    key={ic}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: 18,
                      height: 18,
                      borderRadius: 999,
                      fontSize: ic === '✓' ? 12 : 13,
                      fontWeight: 700,
                      color: '#fff',
                      background: ic === '✓' ? C3D.success : 'rgba(255,255,255,0.9)',
                      boxShadow: '0 1px 2px rgba(0,0,0,.25)',
                    }}
                  >
                    {ic}
                  </span>
                ))}
              </div>
            )}
            {showName && (
              <span
                style={{
                  padding: '1px 6px',
                  borderRadius: 6,
                  fontSize: 12,
                  lineHeight: '16px',
                  fontWeight: occupant.highlighted ? 700 : 500,
                  color: occupant.muted ? '#475569' : '#fff',
                  background: occupant.highlighted
                    ? 'rgba(31,79,214,0.92)'
                    : occupant.muted
                      ? 'rgba(255,255,255,0.75)'
                      : absent
                        ? 'rgba(100,116,139,0.7)'
                        : 'rgba(15,23,42,0.62)',
                  textDecoration: absent ? 'line-through' : undefined,
                }}
              >
                {occupantShortLabel(occupant)}
              </span>
            )}
          </div>
        </Html>
      )}

      {hovered && occupant && (
        <Html center distanceFactor={9} position={[0, present ? 1.85 : 1.25, 0]} zIndexRange={[40, 30]} portal={labelRoot} pointerEvents="none" style={{ pointerEvents: 'none' }}>
          <div
            style={{
              padding: '4px 8px',
              borderRadius: 8,
              background: 'rgba(15,23,42,0.92)',
              color: '#fff',
              fontSize: 13,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(0,0,0,.3)',
            }}
          >
            {occupantTooltip(occupant, mode)}
          </div>
        </Html>
      )}
    </group>
  );
}

export const SeatNode = memo(SeatNodeImpl);
