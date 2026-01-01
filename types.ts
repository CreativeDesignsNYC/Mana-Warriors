
import * as THREE from 'three';

export interface GameConfig {
  player: {
    hpMax: number;
    moveSpeed: number;
    attack: { damage: number; range: number; windup: number; active: number; recovery: number; knockback: number };
    dash: { distance: number; duration: number; iframes: number; cooldown: number };
    postHitInvuln: number;
    manaMax: number;
    specialCost: number;
  };
  scoring: { E1: number; E2: number; E3: number; combo: { killsPerStep: number; maxMultiplier: number } };
  enemies: {
    [key: string]: any;
  };
  upgrades: UpgradeDef[];
  rooms: {
    [key: string]: RoomDef;
  };
  stageChain: { type: string; id: string }[];
}

export type BiomeType = 'beach' | 'jungle' | 'cavern' | 'village' | 'volcanic';

export interface UpgradeDef {
  id: string;
  name: string;
  desc: string;
  effects: {
    attackDamageMul?: number;
    moveSpeedMul?: number;
    dashCooldownMul?: number;
    hpMaxAdd?: number;
    healPerKill?: number;
    projectilePierceAdd?: number;
    manaGainMul?: number;
    specialDamageMul?: number;
    magnetRangeAdd?: number;
    echoStrike?: number;
    dashTrail?: number;
    stormCall?: number; 
    lifeSiphon?: number; 
    dashStrike?: number; 
    manaBloom?: number;  
    phantomBlade?: number; 
    orbitalWisps?: number;
    phantomStep?: number;
  };
}

export interface RoomDef {
  name: string;
  narrative: string;
  biome: BiomeType;
  shape: string;
  radius: number;
  obstacles: ObstacleDef[];
  waves: WaveDef[];
  reward: { upgradePick: { choices: number } };
}

export interface ObstacleDef {
  kind: string;
  x: number;
  y: number;
  r: number;
  hp?: number;
}

export interface WaveDef {
  spawns: SpawnDef[];
  hasChest?: boolean;
}

export interface SpawnDef {
  type: string;
  count: number;
  burst?: number;
  interval?: number;
}

export interface Hazard {
  pos: THREE.Vector3;
  radius: number;
  type: 'poison' | 'void' | 'fire' | 'lava';
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
}

export interface Entity {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  // Fix: Changed from THREE.Mesh to THREE.Object3D to support Groups (used by Player) and Meshes (used by Enemies)
  mesh: THREE.Object3D;
  dead: boolean;
  isElite?: boolean;
  eliteAura?: 'speed' | 'tank' | 'fire';
  update(dt: number, game: any): void;
}
