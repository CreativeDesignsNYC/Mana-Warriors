
import * as THREE from 'three';

export function resolveCircleOverlap(aPos: THREE.Vector3, aR: number, bPos: THREE.Vector3, bR: number) {
  const dx = aPos.x - bPos.x;
  const dz = aPos.z - bPos.z;
  const dist = Math.hypot(dx, dz);
  const min = aR + bR;
  if (dist === 0 || dist >= min) return null;

  // Slippery collision resolution
  const push = (min - dist);
  const nx = dx / dist;
  const nz = dz / dist;
  return new THREE.Vector3(nx * push, 0, nz * push);
}

export function clampToCircle(pos: THREE.Vector3, radius: number) {
  const d = Math.hypot(pos.x, pos.z);
  if (d <= radius) return;
  const nx = pos.x / d;
  const nz = pos.z / d;
  pos.x = nx * radius;
  pos.z = nz * radius;
}

export function applyKnockback(entity: any, sourcePos: THREE.Vector3, strength: number) {
  const dx = entity.pos.x - sourcePos.x;
  const dz = entity.pos.z - sourcePos.z;
  const d = Math.hypot(dx, dz) || 1;
  // Apply impulse directly to velocity for smoothness
  entity.vel.x += (dx / d) * strength;
  entity.vel.z += (dz / d) * strength;
}

export function damagePlayer(game: any, amount: number) {
  const p = game.player;
  if (p.iframes > 0) return false;
  p.hp = Math.max(0, p.hp - amount);
  p.iframes = p.postHitInvuln;
  game.time.addHitstop(0.04);
  return true;
}
