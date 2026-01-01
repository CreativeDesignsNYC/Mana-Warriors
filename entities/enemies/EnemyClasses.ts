
import * as THREE from 'three';
import { Entity } from '../../types';
import { damagePlayer, applyKnockback } from '../../systems/CollisionCombat';
import { sfx } from '../../engine/AudioService';

export class EnemyBase implements Entity {
  public pos: THREE.Vector3;
  public vel = new THREE.Vector3(0, 0, 0);
  public radius: number;
  public hp: number;
  public maxHp: number;
  public speed: number;
  public damage: number;
  public dead = false;
  public mesh: THREE.Mesh;
  public flashT = 0;
  public isElite = false;
  public isBoss = false;
  public isSpawning = true;
  private spawnT = 0.8;
  public separationRadius: number;
  public staggerT = 0;
  
  public eliteAura?: 'speed' | 'tank' | 'fire';
  private auraMesh?: THREE.Mesh;

  protected wobbleTime = Math.random() * Math.PI * 2;
  protected baseScale = new THREE.Vector3(1, 1, 1);

  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3, color: number = 0xef4444) {
    this.pos = pos.clone();
    this.isElite = Math.random() < 0.12 && !def.isBoss;
    this.isBoss = !!def.isBoss;
    
    if (this.isElite) {
      const auras: ('speed' | 'tank' | 'fire')[] = ['speed', 'tank', 'fire'];
      this.eliteAura = auras[Math.floor(Math.random() * auras.length)];
      
      const auraColor = this.eliteAura === 'speed' ? 0x00ffff : (this.eliteAura === 'tank' ? 0xff00ff : 0xff4400);
      const auraGeo = new THREE.RingGeometry(2.0, 2.2, 32);
      const auraMat = new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.3, side: THREE.DoubleSide });
      this.auraMesh = new THREE.Mesh(auraGeo, auraMat);
      this.auraMesh.rotation.x = -Math.PI/2;
      this.auraMesh.position.y = 0.05;
      scene.add(this.auraMesh);
    }

    const scale = this.isElite ? 1.4 : 1.0;
    this.hp = def.hp * (this.isElite ? 2.5 : 1.0);
    this.maxHp = this.hp;
    this.speed = def.speed * (this.isElite ? 0.85 : 1.0);
    this.damage = def.damage || def.contactDamage || 10;
    this.radius = (def.radius ?? 0.5) * scale;
    this.separationRadius = this.radius * 2.5;

    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(this.radius, 12, 10),
      new THREE.MeshStandardMaterial({ 
        color, metalness: 0.5, roughness: 0.2,
        emissive: this.isElite ? 0xff00ff : 0x000000,
        emissiveIntensity: this.isElite ? 0.5 : 0,
        transparent: true,
        opacity: 0
      })
    );
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.baseScale.setScalar(1.0);
  }

  flash() { this.flashT = 0.12; }

  protected applySeparation(game: any) {
    const force = new THREE.Vector3();
    let count = 0;
    for (const other of game.enemies) {
      if (other === this || other.isSpawning) continue;
      const d = this.pos.distanceTo(other.pos);
      if (d < this.separationRadius) {
        const diff = this.pos.clone().sub(other.pos).normalize().divideScalar(d);
        force.add(diff);
        count++;
      }
    }
    if (count > 0) {
      force.divideScalar(count).multiplyScalar(15.0);
      this.vel.add(force);
    }
  }

  update(dt: number, game: any) {
    // CRITICAL FIX: Spawning progress must use raw dt, not scaledDt,
    // otherwise hitstop (which freezes scaledDt) will keep enemies invincible forever
    // if the player is constantly attacking nearby objects.
    const rawDt = game.input ? (1/120) : dt; // Fallback for simple calls

    if (this.isSpawning) {
      this.spawnT -= dt; // We still want it to respect global time if we're truly paused, but hitstop shouldn't lock it
      const progress = 1 - (this.spawnT / 0.8);
      (this.mesh.material as THREE.MeshStandardMaterial).opacity = Math.max(0, Math.min(1, progress));
      const s = Math.max(0.1, progress);
      this.mesh.scale.set(s, s, s);
      this.mesh.position.set(this.pos.x, this.radius * s, this.pos.z);
      if (this.spawnT <= 0) {
        this.isSpawning = false;
        (this.mesh.material as THREE.MeshStandardMaterial).opacity = 1.0;
      }
      return;
    }

    if (this.auraMesh) {
      this.auraMesh.position.set(this.pos.x, 0.05, this.pos.z);
      this.auraMesh.rotation.z += dt * 2;
      this.auraMesh.scale.setScalar(1 + Math.sin(Date.now() * 0.005) * 0.05);
    }

    if (this.flashT > 0) {
      this.flashT -= dt;
      (this.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(0xffffff);
      (this.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 1.0;
    } else if (this.isElite) {
      const eColor = this.eliteAura === 'speed' ? 0x00ffff : (this.eliteAura === 'tank' ? 0xff00ff : 0xff4400);
      (this.mesh.material as THREE.MeshStandardMaterial).emissive.setHex(eColor);
      (this.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0.5 + Math.sin(Date.now() * 0.01) * 0.2;
    } else {
      (this.mesh.material as THREE.MeshStandardMaterial).emissiveIntensity = 0;
    }

    let auraSpeedBonus = 1.0;
    for (const other of game.enemies) {
      if (other !== this && other.isElite && this.pos.distanceTo(other.pos) < 5.0) {
        if (other.eliteAura === 'speed') auraSpeedBonus = 1.5;
        if (other.eliteAura === 'fire' && Math.random() < 0.01) game.spawnParticles(this.pos, 0xff4400, 1, 3);
      }
    }

    this.wobbleTime += dt * 10;
    const speedFactor = (this.vel.length() / (this.speed * auraSpeedBonus + 1));
    const wobbleScaleY = 1.0 + Math.sin(this.wobbleTime) * 0.08 * speedFactor;
    const wobbleScaleXZ = 1.0 - Math.sin(this.wobbleTime) * 0.04 * speedFactor;

    if (this.staggerT > 0) {
        this.staggerT -= dt;
        const s = 1.0 + Math.sin(this.staggerT * 25) * 0.2;
        this.mesh.scale.set(s, s, s);
    } else {
        this.mesh.scale.set(wobbleScaleXZ, wobbleScaleY, wobbleScaleXZ);
    }

    this.applySeparation(game);
    this.pos.addScaledVector(this.vel, dt);
    game.resolveWorldCollisions(this);
    this.mesh.position.set(this.pos.x, this.radius * (this.mesh.scale.y), this.pos.z);
    this.vel.multiplyScalar(Math.pow(0.01, dt));
  }

  takeDamage(game: any, amount: number, sourcePos: THREE.Vector3, knockback: number) {
    if (this.isSpawning) return;
    let mitigation = 1.0;
    for (const other of game.enemies) {
      if (other !== this && other.isElite && other.eliteAura === 'tank' && this.pos.distanceTo(other.pos) < 5.0) {
        mitigation = 0.5; break;
      }
    }
    this.hp -= amount * mitigation;
    this.flash();
    this.staggerT = 0.25;
    game.time.addHitstop(this.isElite ? 0.05 : 0.03);
    sfx.playHit();

    if (sourcePos && knockback) {
      const dx = this.pos.x - sourcePos.x, dz = this.pos.z - sourcePos.z;
      const d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * knockback;
      this.vel.z += (dz / d) * knockback;
    }
    if (this.hp <= 0) {
      this.dead = true;
      if (this.auraMesh) game.scene.remove(this.auraMesh);
      if (this.isBoss) sfx.playBossDeath();
      else sfx.playEnemyDeath();
    }
  }
}

export class E1_Skitter extends EnemyBase {
  public contactCooldown = 0.6;
  public contactTimer = 0;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xef4444);
    this.contactCooldown = def.contactCooldown || 0.6;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    this.contactTimer = Math.max(0, this.contactTimer - dt);
    const px = game.player.pos.x, pz = game.player.pos.z;
    let dx = px - this.pos.x, dz = pz - this.pos.z;
    let d = Math.hypot(dx, dz) || 1;
    const seek = new THREE.Vector3(dx/d, 0, dz/d).multiplyScalar(this.speed);
    this.vel.lerp(seek, 5 * dt);
    if (d < this.radius + game.player.radius && this.contactTimer <= 0) {
      if (damagePlayer(game, this.damage)) {
        this.contactTimer = this.contactCooldown;
        sfx.playHurt();
      }
    }
  }
}

export class E2_Spearman extends EnemyBase {
  public state: 'approach' | 'windup' | 'lunge' | 'recover' = 'approach';
  public timer = 0;
  public lungeDir = new THREE.Vector3();
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const px = game.player.pos.x, pz = game.player.pos.z;
    const dx = px - this.pos.x, dz = pz - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    if (this.state === 'approach') {
      if (dist > 2.2) {
          const seek = new THREE.Vector3(dx/dist, 0, dz/dist).multiplyScalar(this.speed);
          this.vel.lerp(seek, 8 * dt);
      } else { this.state = 'windup'; this.timer = 0.4; this.vel.set(0,0,0); this.lungeDir.set(dx/dist,0,dz/dist); }
    } else if (this.state === 'windup') {
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'lunge'; this.timer = 0.15; }
    } else if (this.state === 'lunge') {
      this.vel.copy(this.lungeDir).multiplyScalar(15);
      if (dist < this.radius + game.player.radius) {
        if (damagePlayer(game, this.damage)) { applyKnockback(game.player, this.pos, 2); sfx.playHurt(); }
      }
      this.timer -= dt;
      if (this.timer <= 0) { this.state = 'recover'; this.timer = 0.6; this.vel.set(0,0,0); }
    } else if (this.state === 'recover') {
      this.timer -= dt;
      if (this.timer <= 0) this.state = 'approach';
    }
  }
}

export class E3_Spitter extends EnemyBase {
  public fireTimer = 1.0;
  public fireCooldown: number;
  public projSpeed: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xa855f7);
    this.fireCooldown = def.fireCooldown || 1.2;
    this.projSpeed = def.projectile?.speed || 7.5;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const px = game.player.pos.x, pz = game.player.pos.z;
    const dx = px - this.pos.x, dz = pz - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    let targetVel = new THREE.Vector3();
    if (dist > 6) targetVel.set((dx/dist)*this.speed, 0, (dz/dist)*this.speed);
    else if (dist < 4) targetVel.set(-(dx/dist)*this.speed, 0, -(dz/dist)*this.speed);
    this.vel.lerp(targetVel, 4 * dt);
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = this.fireCooldown;
      game.spawnProjectile(this.pos, new THREE.Vector3(dx/dist, 0, dz/dist).multiplyScalar(this.projSpeed), this.damage);
    }
  }
}

export class E4_VoidBeast extends EnemyBase {
  public pulseTimer = 2.0;
  public pulseInterval: number;
  public pulseRadius: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0x4c1d95);
    this.pulseInterval = def.pulseInterval || 2.5;
    this.pulseRadius = def.pulseRadius || 4.5;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 3 * dt);
    this.pulseTimer -= dt;
    if (this.pulseTimer <= 0) {
      this.pulseTimer = this.pulseInterval;
      if (d < this.pulseRadius) { 
        if (damagePlayer(game, this.damage)) {
          applyKnockback(game.player, this.pos, 3); 
          sfx.playHurt(); 
        }
      }
      game.spawnParticles(this.pos, 0x4c1d95, 10, 4);
      game.spawnShockwave(this.pos, 0x4c1d95, 0.5);
    }
  }
}

export class E5_Guardian extends EnemyBase {
  public shieldMesh: THREE.Mesh;
  public shieldAngle: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0x34d399); 
    this.shieldAngle = def.shieldAngle || 1.5;
    const sGeo = new THREE.TorusGeometry(this.radius * 1.1, 0.05, 8, 24, this.shieldAngle);
    const sMat = new THREE.MeshStandardMaterial({ color: 0x6ee7b7, emissive: 0x6ee7b7, emissiveIntensity: 1 });
    this.shieldMesh = new THREE.Mesh(sGeo, sMat);
    this.shieldMesh.rotation.x = Math.PI / 2;
    this.mesh.add(this.shieldMesh);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 5 * dt);
    this.mesh.rotation.y = Math.atan2(dx, dz) - this.shieldAngle/2;
    if (d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
  takeDamage(game: any, amount: number, sourcePos: THREE.Vector3, knockback: number) {
    if (this.isSpawning) return;
    const dx = sourcePos.x - this.pos.x, dz = sourcePos.z - this.pos.z;
    const angToSource = Math.atan2(dx, dz);
    const currentRot = Math.atan2(game.player.pos.x - this.pos.x, game.player.pos.z - this.pos.z);
    const diff = Math.abs(angToSource - currentRot);
    if (diff < 0.8) { 
       game.time.addHitstop(0.02);
       this.flash();
       sfx.playHit();
       return; 
    }
    super.takeDamage(game, amount, sourcePos, knockback);
  }
}

export class E6_Warlock extends EnemyBase {
  public summonTimer: number;
  public summonInterval: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xd946ef);
    this.summonInterval = def.summonInterval || 5.0;
    this.summonTimer = 2.0;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    let targetVel = new THREE.Vector3();
    if (dist < 8) targetVel.set(-(dx/dist)*this.speed, 0, -(dz/dist)*this.speed);
    else if (dist > 10) targetVel.set((dx/dist)*this.speed, 0, (dz/dist)*this.speed);
    this.vel.lerp(targetVel, 4 * dt);
    this.summonTimer -= dt;
    if (this.summonTimer <= 0) {
      this.summonTimer = this.summonInterval;
      game.spawnEnemy("E1_Skitter", this.pos.clone().add(new THREE.Vector3(Math.random()-0.5, 0, Math.random()-0.5).multiplyScalar(2)));
      game.spawnParticles(this.pos, 0xd946ef, 10, 5);
    }
    if (dist < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class E7_Reaper extends EnemyBase {
  public attackTimer = 0;
  public attackCooldown: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0x18181b);
    this.attackCooldown = def.attackCooldown || 1.0;
    this.mesh.geometry = new THREE.IcosahedronGeometry(this.radius, 0);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const dist = Math.hypot(dx, dz) || 1;
    this.attackTimer -= dt;
    if (dist < 5 && this.attackTimer <= 0) {
        this.attackTimer = this.attackCooldown;
        this.vel.lerp(new THREE.Vector3((dx/dist)*this.speed*2.5, 0, (dz/dist)*this.speed*2.5), 10 * dt);
    } else if (dist > 0.5) {
        this.vel.lerp(new THREE.Vector3((dx/dist)*this.speed, 0, (dz/dist)*this.speed), 6 * dt);
    }
    if (dist < this.radius + game.player.radius) {
        if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class E8_Lightwisp extends EnemyBase {
  public explosionDamage: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xffffff);
    this.explosionDamage = def.explosionDamage || 50;
    this.mesh.geometry = new THREE.OctahedronGeometry(this.radius, 0);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 8 * dt);
    if (d < this.radius + game.player.radius) {
        this.takeDamage(game, 999, this.pos, 0);
    }
  }
  takeDamage(game: any, amount: number, sourcePos: THREE.Vector3, knockback: number) {
    if (this.isSpawning) return;
    super.takeDamage(game, amount, sourcePos, knockback);
    if (this.hp <= 0) {
      const d = this.pos.distanceTo(game.player.pos);
      if (d < 3.5) damagePlayer(game, this.explosionDamage);
      for (let i=0; i<8; i++) {
        const a = (i/8)*Math.PI*2;
        game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(6), this.damage);
      }
    }
  }
}

export class E9_StarSentry extends EnemyBase {
  public orbitAngle = Math.random() * Math.PI * 2;
  public fireTimer = 1.0;
  public fireInterval: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0x38bdf8);
    this.fireInterval = def.fireInterval || 2.5;
    this.mesh.geometry = new THREE.TorusGeometry(this.radius, 0.1, 8, 16);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    this.orbitAngle += dt * 0.8;
    const targetX = game.player.pos.x + Math.cos(this.orbitAngle) * 7;
    const targetZ = game.player.pos.z + Math.sin(this.orbitAngle) * 7;
    const dx = targetX - this.pos.x, dz = targetZ - this.pos.z;
    this.vel.lerp(new THREE.Vector3(dx*2, 0, dz*2), 5 * dt);
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
        this.fireTimer = this.fireInterval;
        const toPlayer = game.player.pos.clone().sub(this.pos).normalize();
        game.spawnProjectile(this.pos, toPlayer.multiplyScalar(10), this.damage);
    }
  }
}

export class M1_Sentinel extends EnemyBase {
  public fireTimer = 1.0;
  public fireCooldown: number;
  public bulletCount: number;
  public bulletSpeed: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xffd700);
    this.fireCooldown = def.fireCooldown || 1.8;
    this.bulletCount = def.bulletCount || 16;
    this.bulletSpeed = def.bulletSpeed || 6.0;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 2 * dt);
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = this.fireCooldown;
      for (let i=0; i<this.bulletCount; i++) {
        const a = (i/this.bulletCount)*Math.PI*2;
        game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(this.bulletSpeed), this.damage);
      }
    }
    if (d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class M2_Colossus extends EnemyBase {
  public slamTimer: number;
  public slamInterval: number;
  public state: 'walking' | 'slaming' = 'walking';
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0x7c3aed);
    this.mesh.geometry = new THREE.BoxGeometry(this.radius*2, this.radius*2.5, this.radius*2);
    this.slamInterval = def.slamInterval || 3.5;
    this.slamTimer = 2.0;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    if (this.state === 'walking') {
        this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 1.5 * dt);
        this.slamTimer -= dt;
        if (this.slamTimer <= 0) {
            this.state = 'slaming';
            this.slamTimer = 1.0;
            this.vel.set(0,0,0);
        }
    } else {
        this.slamTimer -= dt;
        this.mesh.position.y = this.radius + Math.abs(Math.sin(this.slamTimer * 10)) * 0.5;
        if (this.slamTimer <= 0) {
            this.state = 'walking';
            this.slamTimer = this.slamInterval;
            game.renderer.addShake(1.0);
            sfx.playTrap();
            game.spawnShockwave(this.pos, 0x7c3aed, 0.8);
            game.spawnParticles(this.pos, 0x7c3aed, 30, 10);
            if (d < 7.0) {
                if (damagePlayer(game, this.damage)) applyKnockback(game.player, this.pos, 5);
            }
        }
    }
  }
}

export class Boss1_Archon extends EnemyBase {
  public timer = 2.0;
  public attackCooldown: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xef4444);
    this.attackCooldown = def.attackCooldown || 2.0;
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 2 * dt);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.attackCooldown;
      for(let i=0; i<12; i++) {
        const a = (i/12)*Math.PI*2 + (performance.now()*0.001);
        game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(8), this.damage);
      }
    }
    if (d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class Boss2_VoidQueen extends EnemyBase {
  public timer = 2.0;
  public phase = 1;
  public teleportTimer = 5.0;
  public attackCooldown: number;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xdb2777);
    this.attackCooldown = def.attackCooldown || 1.5;
    this.mesh.geometry = new THREE.TorusKnotGeometry(this.radius, 0.4, 64, 8);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    if (this.phase === 1 && this.hp < this.maxHp * 0.5) {
        this.phase = 2;
        game.renderer.addShake(0.6);
        game.time.addHitstop(0.5);
        this.speed *= 1.5;
    }
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 3 * dt);
    this.timer -= dt;
    if (this.timer <= 0) {
      this.timer = this.phase === 1 ? this.attackCooldown : this.attackCooldown * 0.7;
      const count = this.phase === 1 ? 12 : 24;
      for(let i=0; i<count; i++) {
        const a = (i/count)*Math.PI*2;
        game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(this.phase === 1 ? 6 : 9), this.damage);
      }
      if (this.phase === 2) {
          game.spawnEnemy("E1_Skitter", game.room.randomPerimeterPoint());
      }
    }
    this.teleportTimer -= dt;
    if (this.teleportTimer <= 0) {
        this.teleportTimer = this.phase === 1 ? 6.0 : 4.0;
        game.spawnParticles(this.pos, 0xdb2777, 20, 5);
        this.pos.copy(game.room.randomPerimeterPoint());
        game.spawnParticles(this.pos, 0xdb2777, 20, 5);
    }
    this.mesh.rotation.y += dt * (this.phase === 1 ? 1 : 3);
    this.mesh.rotation.x += dt * 0.5;
    if (d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class Boss3_EternalKing extends EnemyBase {
  public timer = 2.0;
  public phase = 1;
  constructor(scene: THREE.Scene, def: any, pos: THREE.Vector3) {
    super(scene, def, pos, 0xfacc15);
    this.mesh.geometry = new THREE.IcosahedronGeometry(this.radius, 1);
  }
  update(dt: number, game: any) {
    super.update(dt, game);
    if (this.isSpawning) return;
    const dx = game.player.pos.x - this.pos.x, dz = game.player.pos.z - this.pos.z;
    const d = Math.hypot(dx, dz) || 1;
    this.vel.lerp(new THREE.Vector3((dx/d)*this.speed, 0, (dz/d)*this.speed), 3 * dt);
    this.timer -= dt;
    if (this.timer <= 0) {
        this.timer = this.hp > this.maxHp * 0.5 ? 2.0 : 1.0;
        game.renderer.addShake(0.8);
        for (let i=0; i<32; i++) {
            const a = (i/32) * Math.PI * 2 + (Math.sin(performance.now()*0.01));
            game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(8), this.damage);
        }
        if (this.hp < this.maxHp * 0.5) {
          for (let i=0; i<4; i++) {
            const a = (i/4) * Math.PI * 2 + Math.PI/4;
            game.spawnProjectile(this.pos, new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(12), this.damage * 1.5);
          }
        }
    }
    this.mesh.rotation.y += dt * 2.0;
    if (d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) sfx.playHurt();
    }
  }
}

export class EnemyProjectile implements Entity {
  public radius = 0.25;
  public dead = false;
  public mesh: THREE.Mesh;
  public life = 2.0;
  constructor(scene: THREE.Scene, public pos: THREE.Vector3, public vel: THREE.Vector3, public damage: number = 10) {
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(this.radius, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffff00, emissive: 0xffff00, emissiveIntensity: 2 }));
    scene.add(this.mesh);
  }
  update(dt: number, game: any) {
    this.life -= dt;
    if (this.life <= 0) this.dead = true;
    this.pos.addScaledVector(this.vel, dt);
    const d = this.pos.distanceTo(game.player.pos);
    if (!this.dead && d < this.radius + game.player.radius) {
      if (damagePlayer(game, this.damage)) { sfx.playHurt(); }
      this.dead = true;
    }
    this.mesh.position.copy(this.pos);
  }
}
