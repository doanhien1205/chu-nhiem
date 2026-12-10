/** Bàn học (mặt bàn + 4 chân) và chân ghế vẽ bằng InstancedMesh – mỗi loại một draw call. */
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
// nạp khai báo JSX của R3F (ThreeElements: mesh, group…)
import type {} from '@react-three/fiber';
import type { Seat, SeatingRoom } from '../../../shared/types';
import { C3D } from './colors';
import { CHAIR_SEAT_HEIGHT, DESK_DEPTH, DESK_HEIGHT, deskPosition, seatPosition, uniqueDesks, type RoomGeometry } from './layout';

type Vec3 = [number, number, number];

function InstancedBoxes({ items, size, color }: { items: ReadonlyArray<Vec3>; size: Vec3; color: string }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const tmp = new THREE.Object3D();
    items.forEach((p, i) => {
      tmp.position.set(p[0], p[1], p[2]);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  if (items.length === 0) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} />
    </instancedMesh>
  );
}

export function Desks({ seats, geo, room }: { seats: ReadonlyArray<Seat>; geo: RoomGeometry; room: SeatingRoom }) {
  const { tops, panels, legs, chairLegs } = useMemo(() => {
    const tops: Vec3[] = [];
    const panels: Vec3[] = [];
    const legs: Vec3[] = [];
    const hw = geo.deskWidth / 2 - 0.04;
    const hd = DESK_DEPTH / 2 - 0.04;
    for (const d of uniqueDesks(seats)) {
      const p = deskPosition(d, geo);
      tops.push([p.x, DESK_HEIGHT, p.z]);
      panels.push([p.x, DESK_HEIGHT - 0.2, p.z - hd]);
      for (const sx of [-hw, hw]) for (const sz of [-hd, hd]) legs.push([p.x + sx, DESK_HEIGHT / 2, p.z + sz]);
    }
    const chairLegs: Vec3[] = [];
    for (const s of seats) {
      const c = seatPosition(s, geo, room);
      for (const sx of [-0.17, 0.17]) for (const sz of [-0.16, 0.16]) chairLegs.push([c.x + sx, CHAIR_SEAT_HEIGHT / 2, c.z + sz]);
    }
    return { tops, panels, legs, chairLegs };
  }, [seats, geo, room]);

  return (
    <group>
      <InstancedBoxes items={tops} size={[geo.deskWidth, 0.04, DESK_DEPTH]} color={C3D.deskTop} />
      <InstancedBoxes items={panels} size={[geo.deskWidth - 0.06, 0.36, 0.02]} color={C3D.deskEdge} />
      <InstancedBoxes items={legs} size={[0.04, DESK_HEIGHT, 0.04]} color={C3D.metal} />
      <InstancedBoxes items={chairLegs} size={[0.03, CHAIR_SEAT_HEIGHT, 0.03]} color={C3D.metal} />
    </group>
  );
}
