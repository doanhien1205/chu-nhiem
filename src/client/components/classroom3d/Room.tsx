/** Phòng học: sàn, tường (chỉ thấy từ bên trong – kiểu "nhà búp bê"), bảng, bục + bàn giáo viên, cửa ra vào, cửa sổ. */
import { useMemo } from 'react';
import * as THREE from 'three';
// nạp khai báo JSX của R3F (ThreeElements: mesh, group…)
import type {} from '@react-three/fiber';
import { C3D } from './colors';
import { WALL_HEIGHT, type RoomGeometry } from './layout';

const PLANK = 0.6;

export function Room({ geo }: { geo: RoomGeometry }) {
  const { width, depth, boardZ } = geo;
  const boardWidth = Math.min(width * 0.6, 5);
  const planks = useMemo(() => {
    const xs: number[] = [];
    for (let x = -width / 2 + PLANK; x < width / 2 - 0.01; x += PLANK) xs.push(x);
    return xs;
  }, [width]);

  return (
    <group>
      {/* Sàn gỗ + đường ván */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[width, depth]} />
        <meshStandardMaterial color={C3D.floor} roughness={0.9} />
      </mesh>
      {planks.map((x) => (
        <mesh key={x} position={[x, 0.001, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.015, depth]} />
          <meshBasicMaterial color={C3D.floorLine} />
        </mesh>
      ))}

      {/* Tường: mặt quay vào trong, nhìn từ ngoài sẽ trong suốt */}
      <mesh position={[0, WALL_HEIGHT / 2, boardZ]} receiveShadow>
        <planeGeometry args={[width, WALL_HEIGHT]} />
        <meshStandardMaterial color={C3D.wallBack} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[0, WALL_HEIGHT / 2, depth / 2]} rotation={[0, Math.PI, 0]} receiveShadow>
        <planeGeometry args={[width, WALL_HEIGHT]} />
        <meshStandardMaterial color={C3D.wall} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[-width / 2, WALL_HEIGHT / 2, 0]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[depth, WALL_HEIGHT]} />
        <meshStandardMaterial color={C3D.wall} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[width / 2, WALL_HEIGHT / 2, 0]} rotation={[0, -Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[depth, WALL_HEIGHT]} />
        <meshStandardMaterial color={C3D.wall} side={THREE.FrontSide} />
      </mesh>

      {/* Bảng xanh đen + khung + máng phấn */}
      <group position={[0, 1.6, boardZ + 0.02]}>
        <mesh position={[0, 0, -0.005]}>
          <boxGeometry args={[boardWidth + 0.14, 1.36, 0.03]} />
          <meshStandardMaterial color={C3D.boardFrame} />
        </mesh>
        <mesh position={[0, 0, 0.012]}>
          <boxGeometry args={[boardWidth, 1.22, 0.01]} />
          <meshStandardMaterial color={C3D.board} roughness={0.95} />
        </mesh>
        <mesh position={[0, -0.7, 0.06]}>
          <boxGeometry args={[boardWidth, 0.04, 0.1]} />
          <meshStandardMaterial color={C3D.chalkTray} />
        </mesh>
      </group>

      {/* Bục giảng */}
      <mesh position={[0, 0.06, boardZ + 0.8]} receiveShadow castShadow>
        <boxGeometry args={[Math.min(width - 0.4, boardWidth + 2), 0.12, 1.6]} />
        <meshStandardMaterial color={C3D.deskEdge} roughness={0.85} />
      </mesh>

      {/* Bàn giáo viên */}
      <group position={[geo.teacherDesk.x, 0.12, geo.teacherDesk.z]}>
        <mesh position={[0, 0.76, 0]} castShadow receiveShadow>
          <boxGeometry args={[1.4, 0.05, 0.7]} />
          <meshStandardMaterial color={C3D.teacherDesk} />
        </mesh>
        <mesh position={[0, 0.38, 0.32]} castShadow>
          <boxGeometry args={[1.36, 0.72, 0.04]} />
          <meshStandardMaterial color={C3D.teacherDesk} />
        </mesh>
        <mesh position={[-0.66, 0.38, 0]} castShadow>
          <boxGeometry args={[0.04, 0.72, 0.66]} />
          <meshStandardMaterial color={C3D.teacherDesk} />
        </mesh>
        <mesh position={[0.66, 0.38, 0]} castShadow>
          <boxGeometry args={[0.04, 0.72, 0.66]} />
          <meshStandardMaterial color={C3D.teacherDesk} />
        </mesh>
        {/* sổ + hộp phấn */}
        <mesh position={[0.3, 0.8, -0.05]} castShadow>
          <boxGeometry args={[0.3, 0.03, 0.22]} />
          <meshStandardMaterial color={C3D.brand} />
        </mesh>
        <mesh position={[-0.35, 0.82, 0]} castShadow>
          <boxGeometry args={[0.14, 0.07, 0.1]} />
          <meshStandardMaterial color="#f8fafc" />
        </mesh>
      </group>

      {/* Cửa ra vào */}
      <group position={[geo.door.x, 0, geo.door.wall === 'front' ? geo.door.z + 0.03 : geo.door.z - 0.03]} rotation={[0, geo.door.wall === 'front' ? 0 : Math.PI, 0]}>
        <mesh position={[0, 1.07, 0]} castShadow>
          <boxGeometry args={[1.05, 2.14, 0.05]} />
          <meshStandardMaterial color="#6b4a2b" />
        </mesh>
        <mesh position={[0, 1.05, 0.02]}>
          <boxGeometry args={[0.92, 2.04, 0.05]} />
          <meshStandardMaterial color={C3D.door} />
        </mesh>
        <mesh position={[0.34, 1.0, 0.07]}>
          <sphereGeometry args={[0.035, 12, 8]} />
          <meshStandardMaterial color={C3D.doorHandle} metalness={0.6} roughness={0.3} />
        </mesh>
      </group>

      {/* Cửa sổ */}
      {geo.windows.map((w) => {
        const x = w.side === 'left' ? -width / 2 + 0.02 : width / 2 - 0.02;
        return (
          <group key={`${w.side}${w.z}`} position={[x, 1.75, w.z]} rotation={[0, w.side === 'left' ? Math.PI / 2 : -Math.PI / 2, 0]}>
            <mesh>
              <boxGeometry args={[1.5, 1.3, 0.03]} />
              <meshStandardMaterial color={C3D.windowFrame} />
            </mesh>
            <mesh position={[0, 0, 0.02]}>
              <planeGeometry args={[1.36, 1.16]} />
              <meshStandardMaterial color={C3D.windowGlass} emissive={C3D.windowGlass} emissiveIntensity={0.35} transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0, 0.03]}>
              <boxGeometry args={[0.04, 1.16, 0.01]} />
              <meshStandardMaterial color={C3D.windowFrame} />
            </mesh>
            <mesh position={[0, 0, 0.03]}>
              <boxGeometry args={[1.36, 0.04, 0.01]} />
              <meshStandardMaterial color={C3D.windowFrame} />
            </mesh>
          </group>
        );
      })}
    </group>
  );
}
