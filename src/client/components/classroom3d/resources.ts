/**
 * Hình khối & vật liệu dùng chung (tạo một lần cho cả cảnh) – các nhóm dùng chúng đặt `dispose={null}`
 * để R3F không giải phóng tài nguyên chia sẻ khi một nhân vật/ghế bị gỡ.
 */
import * as THREE from 'three';

export const GEO = {
  chairSeat: new THREE.BoxGeometry(0.4, 0.04, 0.38),
  chairBack: new THREE.BoxGeometry(0.4, 0.36, 0.03),
  head: new THREE.SphereGeometry(0.13, 20, 16),
  hairCap: new THREE.SphereGeometry(0.138, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52),
  ponytail: new THREE.SphereGeometry(0.075, 12, 10),
  torso: new THREE.CapsuleGeometry(0.15, 0.26, 6, 14),
  arm: new THREE.CapsuleGeometry(0.045, 0.26, 4, 8),
  thigh: new THREE.BoxGeometry(0.13, 0.12, 0.36),
  shin: new THREE.BoxGeometry(0.11, 0.42, 0.11),
  ring: new THREE.RingGeometry(0.34, 0.44, 40),
  ringOuter: new THREE.RingGeometry(0.5, 0.58, 48),
  ringSelected: new THREE.RingGeometry(0.6, 0.68, 48),
  hit: new THREE.CylinderGeometry(0.34, 0.34, 1.4, 12),
} as const;

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

/** Vật liệu chuẩn theo màu (+ tuỳ chọn trong suốt / phát sáng), lưu đệm theo khoá */
export function mat(color: string, opts: { opacity?: number; emissive?: number; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const key = `${color}|${opts.opacity ?? 1}|${opts.emissive ?? 0}|${opts.side ?? THREE.FrontSide}`;
  let m = materialCache.get(key);
  if (!m) {
    const opacity = opts.opacity ?? 1;
    m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.75,
      metalness: 0.02,
      transparent: opacity < 1,
      opacity,
      side: opts.side ?? THREE.FrontSide,
      emissive: opts.emissive ? new THREE.Color(color) : new THREE.Color('#000000'),
      emissiveIntensity: opts.emissive ?? 0,
      depthWrite: opacity >= 1,
    });
    materialCache.set(key, m);
  }
  return m;
}

/** Vòng sáng trên sàn (không bị đổ bóng, vẽ sau sàn) */
export function ringMat(color: string, opacity = 0.85): THREE.MeshBasicMaterial {
  const key = `ring|${color}|${opacity}`;
  let m = ringCache.get(key);
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
    ringCache.set(key, m);
  }
  return m;
}
const ringCache = new Map<string, THREE.MeshBasicMaterial>();
