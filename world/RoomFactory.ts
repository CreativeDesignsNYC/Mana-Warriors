
import * as THREE from 'three';
import { RoomDef, BiomeType } from '../types';

export function loadRoom(game: any, roomDef: RoomDef) {
  for (const o of game.obstacles) {
    if (o.mesh) game.scene.remove(o.mesh);
    if (o.light) game.scene.remove(o.light);
    if (o.flame) game.scene.remove(o.flame);
  }
  game.obstacles = [];
  game.foliage = [];

  const theme = getBiomeTheme(roomDef.biome);
  game.room = {
    shape: roomDef.shape,
    radius: roomDef.radius,
    theme,
    biome: roomDef.biome,
    randomPerimeterPoint: () => randomPerimeterPoint(roomDef.shape, roomDef.radius),
    farthestPerimeterPointFrom: (p: THREE.Vector3) => farthestPerimeterPointFrom(roomDef.shape, roomDef.radius, p)
  };

  if (roomDef.obstacles?.length) {
    for (const ob of roomDef.obstacles) {
      const pos = new THREE.Vector3(ob.x, 0, ob.y);
      const radius = ob.r;
      if (ob.kind === "pillar") {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 2.5, 12), new THREE.MeshStandardMaterial({ color: theme.pillar, roughness: 0.9 }));
        mesh.position.set(pos.x, 1.25, pos.z); mesh.castShadow = true; mesh.receiveShadow = true; game.scene.add(mesh);
        game.obstacles.push({ pos, radius, mesh });
      } else if (ob.kind === "crystal") {
        const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(radius, 0), new THREE.MeshStandardMaterial({ color: theme.ring, emissive: theme.ring, emissiveIntensity: 0.8, transparent: true, opacity: 0.9 }));
        mesh.position.set(pos.x, radius, pos.z); mesh.castShadow = true; game.scene.add(mesh);
        const light = new THREE.PointLight(theme.ring, 2, 8); light.position.set(pos.x, radius + 1, pos.z); game.scene.add(light);
        game.obstacles.push({ pos, radius, mesh, hp: 3, isCrystal: true, light });
      } else if (ob.kind === "hut") {
          const hut = new THREE.Group();
          const base = new THREE.Mesh(new THREE.BoxGeometry(radius*1.5, 1, radius*1.5), new THREE.MeshStandardMaterial({ color: 0x4a3728 }));
          const roof = new THREE.Mesh(new THREE.ConeGeometry(radius*1.2, 1.5, 4), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
          roof.position.y = 1.25; hut.add(base); hut.add(roof);
          hut.position.set(pos.x, 0.5, pos.z); hut.castShadow = true; game.scene.add(hut);
          game.obstacles.push({ pos, radius: radius, mesh: hut, isStructure: true });
      } else if (ob.kind === "trap") {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(radius * 2, 0.1, radius * 2), new THREE.MeshStandardMaterial({ color: 0x331111 }));
        mesh.position.set(pos.x, 0.05, pos.z); mesh.receiveShadow = true; game.scene.add(mesh);
        game.obstacles.push({ pos, radius, mesh, isTrap: true, state: 'idle', timer: Math.random() * 3, spikes: new THREE.Group() });
      }
    }
  }

  // Biome specific decorations
  spawnFoliage(game, theme, roomDef.radius);
  spawnDecorations(game, theme, roomDef.radius);

  // Floor
  const floor = new THREE.Mesh(new THREE.CircleGeometry(roomDef.radius + 2, 64), new THREE.MeshStandardMaterial({ color: theme.floor, roughness: 1, metalness: 0.1 }));
  floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; game.scene.add(floor);
  game.obstacles.push({ mesh: floor, isFloor: true });

  // Boundary Ring
  const ring = new THREE.Mesh(new THREE.RingGeometry(roomDef.radius, roomDef.radius + 0.4, 64), new THREE.MeshStandardMaterial({ color: theme.ring, emissive: theme.ring, emissiveIntensity: 0.5 }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; game.scene.add(ring);
  game.obstacles.push({ mesh: ring });

  game.renderer.scene.background = new THREE.Color(theme.background);
}

function spawnFoliage(game: any, theme: any, roomRadius: number) {
    const count = theme.type === 'jungle' ? 60 : 25;
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2, dist = Math.random() * roomRadius * 0.95;
        const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
        const color = theme.type === 'beach' ? 0x4ade80 : 0x14532d;
        const geo = new THREE.ConeGeometry(0.12 + Math.random()*0.1, 0.4 + Math.random()*0.4, 4);
        const mat = new THREE.MeshStandardMaterial({ color, roughness: 1.0 });
        const mesh = new THREE.Mesh(geo, mat); mesh.position.set(x, 0.2, z); mesh.receiveShadow = true; game.scene.add(mesh);
        game.foliage.push({ mesh, pos: new THREE.Vector3(x, 0, z) });
    }
}

function spawnDecorations(game: any, theme: any, roomRadius: number) {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random(), dist = roomRadius * (1.1 + Math.random() * 0.4);
    const x = Math.cos(angle) * dist, z = Math.sin(angle) * dist;
    
    if (theme.type === 'beach') {
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 2), new THREE.MeshStandardMaterial({ color: 0x8b4513 }));
        const leaves = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 8), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
        leaves.position.y = 1.2; trunk.position.y = 1;
        const tree = new THREE.Group(); tree.add(trunk); tree.add(leaves); tree.position.set(x, 0, z); tree.rotation.z = (Math.random()-0.5)*0.3; game.scene.add(tree);
        game.obstacles.push({ mesh: tree });
    } else if (theme.type === 'volcanic') {
        const size = 0.5 + Math.random();
        const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(size), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 1 }));
        rock.position.set(x, size*0.5, z); game.scene.add(rock);
        game.obstacles.push({ mesh: rock });
    } else if (theme.type === 'jungle') {
        const totem = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 2.5, 6), new THREE.MeshStandardMaterial({ color: 0x4d2c00 }));
        totem.position.set(x, 1.25, z); game.scene.add(totem);
        game.obstacles.push({ mesh: totem });
    }
  }
}

function getBiomeTheme(biome: BiomeType) {
  switch(biome) {
    case 'beach': return { type: 'beach', floor: 0xedc9af, ring: 0x0ea5e9, background: 0x7dd3fc, pillar: 0xd4d4d8 };
    case 'jungle': return { type: 'jungle', floor: 0x14532d, ring: 0x22c55e, background: 0x022c22, pillar: 0x064e3b };
    case 'cavern': return { type: 'cavern', floor: 0x171717, ring: 0x8b5cf6, background: 0x0a0a0a, pillar: 0x262626 };
    case 'volcanic': return { type: 'volcanic', floor: 0x1c1917, ring: 0xf97316, background: 0x0c0a09, pillar: 0x44403c };
    case 'village': return { type: 'village', floor: 0x78350f, ring: 0xfacc15, background: 0x451a03, pillar: 0x92400e };
    default: return { type: 'forest', floor: 0x0a1a0c, ring: 0x22c55e, background: 0x020a02, pillar: 0x14532d };
  }
}

function randomPerimeterPoint(shape: string, radius: number) {
  const a = Math.random() * Math.PI * 2; return new THREE.Vector3(Math.cos(a) * (radius - 1), 0, Math.sin(a) * (radius - 1));
}

function farthestPerimeterPointFrom(shape: string, radius: number, p: THREE.Vector3) {
  const a = Math.atan2(p.z, p.x) + Math.PI; return new THREE.Vector3(Math.cos(a) * (radius - 1), 0, Math.sin(a) * (radius - 1));
}
