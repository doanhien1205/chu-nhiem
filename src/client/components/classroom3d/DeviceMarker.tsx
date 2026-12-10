/** Biểu tượng thiết bị trong phòng: camera (hộp + ống kính), cảm biến (cầu xanh), đầu đọc thẻ (bảng nhỏ). */
import { useState, type RefObject } from 'react';
import { Html } from '@react-three/drei';
import type { ThreeEvent } from '@react-three/fiber';
import { DEVICE_KIND_LABEL } from '../../../shared/labels';
import { C3D } from './colors';
import type { Classroom3DDevice } from './types';

export function DeviceMarker({
  device,
  position,
  rotationY,
  onSelect,
  labelRoot,
}: {
  device: Classroom3DDevice;
  position: [number, number, number];
  rotationY: number;
  onSelect?: (id: number) => void;
  labelRoot: RefObject<HTMLElement>;
}) {
  const [hover, setHover] = useState(false);
  const off = !device.active;
  const onClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (e.delta > 6) return;
    onSelect?.(device.id);
  };
  const handlers = {
    onClick,
    onPointerOver: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      setHover(true);
      document.body.style.cursor = 'pointer';
    },
    onPointerOut: () => {
      setHover(false);
      document.body.style.cursor = '';
    },
  };

  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {device.kind === 'camera' && (
        <group {...handlers}>
          <mesh position={[0, 0.12, 0.08]}>
            <boxGeometry args={[0.05, 0.2, 0.05]} />
            <meshStandardMaterial color={C3D.metal} />
          </mesh>
          <mesh castShadow>
            <boxGeometry args={[0.2, 0.14, 0.3]} />
            <meshStandardMaterial color={off ? C3D.deviceInactive : C3D.deviceCamera} />
          </mesh>
          <mesh position={[0, 0, -0.18]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.055, 0.065, 0.08, 16]} />
            <meshStandardMaterial color={off ? C3D.deviceInactive : C3D.deviceLens} metalness={0.4} roughness={0.3} />
          </mesh>
          <mesh position={[0.06, 0.045, -0.151]}>
            <sphereGeometry args={[0.015, 8, 8]} />
            <meshBasicMaterial color={off ? '#6b7280' : '#ef4444'} toneMapped={false} />
          </mesh>
        </group>
      )}
      {device.kind === 'sensor' && (
        <group {...handlers}>
          <mesh castShadow>
            <sphereGeometry args={[0.12, 20, 16]} />
            <meshStandardMaterial
              color={off ? C3D.deviceInactive : C3D.deviceSensor}
              emissive={off ? '#000000' : C3D.deviceSensor}
              emissiveIntensity={off ? 0 : 0.35}
            />
          </mesh>
          <mesh position={[0, -0.13, 0]}>
            <cylinderGeometry args={[0.08, 0.1, 0.04, 16]} />
            <meshStandardMaterial color={C3D.metal} />
          </mesh>
        </group>
      )}
      {(device.kind === 'rfid' || device.kind === 'other') && (
        <group {...handlers}>
          <mesh castShadow>
            <boxGeometry args={[0.2, 0.28, 0.04]} />
            <meshStandardMaterial color={off ? C3D.deviceInactive : device.kind === 'rfid' ? C3D.deviceRfid : '#7c3aed'} />
          </mesh>
          <mesh position={[0, 0.03, 0.021]}>
            <planeGeometry args={[0.14, 0.1]} />
            <meshBasicMaterial color={off ? '#d1d5db' : '#93c5fd'} toneMapped={false} />
          </mesh>
          <mesh position={[0, -0.09, 0.022]}>
            <circleGeometry args={[0.02, 12]} />
            <meshBasicMaterial color={off ? '#6b7280' : '#22c55e'} toneMapped={false} />
          </mesh>
        </group>
      )}
      {hover && (
        <Html center distanceFactor={9} position={[0, 0.35, 0]} zIndexRange={[40, 30]} portal={labelRoot} pointerEvents="none" style={{ pointerEvents: 'none' }}>
          <div style={{ padding: '3px 8px', borderRadius: 8, background: 'rgba(15,23,42,0.92)', color: '#fff', fontSize: 12, whiteSpace: 'nowrap' }}>
            {DEVICE_KIND_LABEL[device.kind]}: {device.name}
            {off ? ' (đang tắt)' : ''}
          </div>
        </Html>
      )}
    </group>
  );
}
