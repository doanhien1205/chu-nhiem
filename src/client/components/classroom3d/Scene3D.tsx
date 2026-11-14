/**
 * Cảnh 3D (Three.js qua @react-three/fiber v9 + drei v10). Được nạp trễ (chunk riêng) bởi `Classroom3D`.
 * - `frameloop="demand"`: chỉ vẽ lại khi camera/props đổi (OrbitControls tự invalidate; đổi props → effect invalidate).
 * - Preset camera đổi → nội suy mượt trong useFrame; người dùng kéo xoay thì dừng nội suy.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { C3D } from './colors';
import { DeviceMarker } from './DeviceMarker';
import { Desks } from './Furniture';
import { MAX_CAMERA_DISTANCE, MIN_CAMERA_DISTANCE, cameraPresetFor, computeRoomGeometry, seatPosition, type RoomGeometry } from './layout';
import { Room } from './Room';
import { SeatNode } from './StudentFigure';
import type { CameraPreset, Classroom3DDevice, Classroom3DProps } from './types';

type ControlsImpl = ComponentRef<typeof OrbitControls>;

function CameraRig({ preset, geo, controls }: { preset: CameraPreset; geo: RoomGeometry; controls: React.RefObject<ControlsImpl | null> }) {
  const camera = useThree((s) => s.camera);
  const invalidate = useThree((s) => s.invalidate);
  const goal = useRef<{ pos: THREE.Vector3; target: THREE.Vector3; until: number } | null>(null);
  const placed = useRef(false);

  useEffect(() => {
    const p = cameraPresetFor(preset, geo);
    const pos = new THREE.Vector3(...p.position);
    const target = new THREE.Vector3(...p.target);
    const c = controls.current;
    if (!placed.current) {
      placed.current = true;
      camera.position.copy(pos);
      if (c) {
        c.target.copy(target);
        c.update();
      } else camera.lookAt(target);
      goal.current = null;
    } else {
      goal.current = { pos, target, until: performance.now() + 2500 };
    }
    invalidate();
  }, [preset, geo, camera, controls, invalidate]);

  useEffect(() => {
    const c = controls.current;
    if (!c) return;
    const stop = () => {
      goal.current = null;
    };
    c.addEventListener('start', stop);
    return () => c.removeEventListener('start', stop);
  }, [controls]);

  useFrame((state, delta) => {
    const g = goal.current;
    if (!g) return;
    const k = 1 - Math.exp(-Math.min(delta, 0.1) * 5);
    const c = controls.current;
    camera.position.lerp(g.pos, k);
    if (c) {
      c.target.lerp(g.target, k);
      c.update();
    } else camera.lookAt(g.target);
    const done = camera.position.distanceTo(g.pos) < 0.02 && (!c || c.target.distanceTo(g.target) < 0.02);
    if (done || performance.now() > g.until) goal.current = null;
    else state.invalidate();
  });
  return null;
}

/** Vẽ lại một khung khi dữ liệu đổi (frameloop demand) */
function Invalidator({ deps }: { deps: ReadonlyArray<unknown> }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    invalidate();
  }, deps);
  return null;
}

function devicePlacement(d: Classroom3DDevice, geo: RoomGeometry): { position: [number, number, number]; rotationY: number } {
  const p = d.position;
  const isDefault = p.x === 0 && p.z === 0;
  if (d.kind === 'rfid' && isDefault) {
    // đặt cạnh cửa ra vào
    const left = geo.door.x < 0;
    const front = geo.door.wall === 'front';
    return {
      position: [geo.door.x + (left ? 0.85 : -0.85), 1.3, geo.door.z + (front ? 0.04 : -0.04)],
      rotationY: front ? 0 : Math.PI,
    };
  }
  const hw = geo.width / 2 - 0.1;
  const hd = geo.depth / 2 - 0.1;
  return {
    position: [Math.max(-hw, Math.min(hw, p.x)), Math.max(0.1, Math.min(3.1, p.y)), Math.max(-hd, Math.min(hd, p.z))],
    rotationY: (p.ry * Math.PI) / 180,
  };
}

export default function Scene3D({
  room,
  seats,
  occupants,
  mode,
  selectedSeatId = null,
  onSelectSeat,
  devices = [],
  onSelectDevice,
  showLabels = true,
  cameraPreset = 'orbit',
}: Classroom3DProps) {
  const geo = useMemo(() => computeRoomGeometry(room), [room]);
  const controls = useRef<ControlsImpl | null>(null);
  // Nhãn Html được gắn vào div riêng này (không có con do React quản lý) → gỡ Canvas không xung đột removeChild
  const labelRoot = useRef<HTMLDivElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const interactive = Boolean(onSelectSeat);

  const selectedRef = useRef(selectedSeatId);
  selectedRef.current = selectedSeatId;
  const onSelectRef = useRef(onSelectSeat);
  onSelectRef.current = onSelectSeat;
  const handleSelect = useCallback((id: string) => {
    onSelectRef.current?.(selectedRef.current === id ? null : id);
  }, []);
  const handleHover = useCallback((id: string | null) => {
    setHovered(id);
    document.body.style.cursor = id ? 'pointer' : '';
  }, []);
  useEffect(() => () => void (document.body.style.cursor = ''), []);

  const shadowExtent = Math.max(geo.width, geo.depth) * 0.65;

  return (
    <>
    <Canvas
      shadows
      dpr={[1, 1.5]}
      frameloop="demand"
      camera={{ fov: 50, near: 0.1, far: 200, position: cameraPresetFor(cameraPreset, geo).position }}
      gl={{ antialias: true, powerPreference: 'default' }}
      aria-label="Mô phỏng lớp học 3D"
    >
      <color attach="background" args={[C3D.sky]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={['#ffffff', '#c9b08c', 0.55]} />
      <directionalLight
        position={[geo.width * 0.4 + 3, 9, geo.depth * 0.3 + 2]}
        intensity={1.35}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
        shadow-normalBias={0.02}
        shadow-camera-left={-shadowExtent}
        shadow-camera-right={shadowExtent}
        shadow-camera-top={shadowExtent}
        shadow-camera-bottom={-shadowExtent}
        shadow-camera-near={1}
        shadow-camera-far={40}
      />

      <Room geo={geo} />
      <Desks seats={seats} geo={geo} room={room} />
      {seats.map((s) => {
        const p = seatPosition(s, geo, room);
        return (
          <SeatNode
            key={s.id}
            seatId={s.id}
            x={p.x}
            z={p.z}
            occupant={occupants[s.id]}
            mode={mode}
            selected={selectedSeatId === s.id}
            hovered={hovered === s.id}
            showLabels={showLabels}
            interactive={interactive}
            onSelect={handleSelect}
            onHover={handleHover}
            labelRoot={labelRoot as React.RefObject<HTMLElement>}
          />
        );
      })}
      {devices.map((d) => {
        const pl = devicePlacement(d, geo);
        return <DeviceMarker key={d.id} device={d} position={pl.position} rotationY={pl.rotationY} onSelect={onSelectDevice} labelRoot={labelRoot as React.RefObject<HTMLElement>} />;
      })}

      <OrbitControls
        ref={controls}
        makeDefault
        enableDamping={false}
        minDistance={MIN_CAMERA_DISTANCE}
        maxDistance={MAX_CAMERA_DISTANCE}
        minPolarAngle={0}
        maxPolarAngle={Math.PI / 2 - 0.08}
      />
      <CameraRig preset={cameraPreset} geo={geo} controls={controls} />
      <Invalidator deps={[occupants, seats, selectedSeatId, showLabels, devices, hovered]} />
    </Canvas>
    <div ref={labelRoot} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" />
    </>
  );
}
