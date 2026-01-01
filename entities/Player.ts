
import * as THREE from 'three';
import { Entity } from '../types';
import { sfx } from '../engine/AudioService';

export class Player implements Entity {
  public pos = new THREE.Vector3(0, 0, 0);
  public vel = new THREE.Vector3(0, 0, 0);
  public radius = 0.55;
  public mesh: THREE.Group;
  private innerMesh: THREE.Mesh;
  private visor: THREE.Mesh;
  private slashMesh: THREE.Mesh;
  private weaponGroup: THREE.Group;
  private bladeMesh: THREE.Mesh;
  private bladeCore: THREE.Mesh;

  public hpMax: number;
  public hp: number;
  public moveSpeed: number;
  public attackDamage: number;
  public attackRange: number;
  public attackWindup: number;
  public attackActive: number;
  public attackRecovery: number;
  public attackKnockback: number;

  public dashDistance: number;
  public dashDuration: number;
  public dashIframes: number;
  public dashCooldown: number;

  public manaMax: number;
  public mana: number;
  public specialCost: number;
  public manaGainMul = 1.0;
  public specialDamageMul = 1.0;
  public magnetRange = 4.0;

  public iframes = 0;
  public postHitInvuln: number;
  public facing = new THREE.Vector3(0, 0, 1); // +Z is Forward
  public targetRotation = 0;
  
  public attackState: 'idle' | 'windup' | 'active' | 'recover' = 'idle';
  public attackTimer = 0;
  private _swingHitSet = new Set<any>();

  public dashState: 'ready' | 'dashing' = 'ready';
  public dashTimer = 0;
  public dashCdTimer = 0;
  public dashDir = new THREE.Vector3(0, 0, 0);
  private ghostTimer = 0;
  private dashHitEnemies = new Set<any>();

  public healPerKill = 0;
  public echoStrike = false;
  public dashTrail = false;
  public dashStrikeDamage = 0;
  public manaBloom = false;
  public phantomBladeMod = 1.0;
  public orbitalWispsCount = 0;
  private wisps: THREE.Mesh[] = [];
  public phantomStep = false;

  private bobTime = 0;

  constructor(scene: THREE.Scene, def: any) {
    this.hpMax = def.hpMax; this.hp = def.hpMax;
    this.moveSpeed = def.moveSpeed; this.attackDamage = def.attack.damage;
    this.attackRange = def.attack.range; this.attackWindup = def.attack.windup;
    this.attackActive = def.attack.active; this.attackRecovery = def.attack.recovery;
    this.attackKnockback = def.attack.knockback; this.dashDistance = def.dash.distance;
    this.dashDuration = def.dash.duration; this.dashIframes = def.dash.iframes;
    this.dashCooldown = def.dash.cooldown; this.postHitInvuln = def.postHitInvuln;
    this.manaMax = def.manaMax; this.mana = 0; this.specialCost = def.specialCost;

    this.mesh = new THREE.Group();
    
    // Character Body
    const geometry = new THREE.CapsuleGeometry(this.radius * 0.85, 0.6, 4, 12);
    const material = new THREE.MeshStandardMaterial({ color: 0x3b82f6 });
    this.innerMesh = new THREE.Mesh(geometry, material);
    this.innerMesh.position.y = 0.7;
    this.innerMesh.castShadow = true;
    this.mesh.add(this.innerMesh);

    // Visor/Eye (Orientation cue - front face)
    const visorGeo = new THREE.BoxGeometry(0.5, 0.12, 0.15);
    const visorMat = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x60a5fa, emissiveIntensity: 2 });
    this.visor = new THREE.Mesh(visorGeo, visorMat);
    this.visor.position.set(0, 1.05, 0.35); // Faces +Z
    this.mesh.add(this.visor);

    // Mana Weapon Manifestation
    this.weaponGroup = new THREE.Group();
    
    // Outer Blade Glow
    const bladeGeo = new THREE.BoxGeometry(0.08, 2.0, 0.5);
    const bladeMat = new THREE.MeshStandardMaterial({ 
      color: 0x60a5fa, 
      emissive: 0x3b82f6, 
      emissiveIntensity: 3, 
      transparent: true, 
      opacity: 0,
      blending: THREE.AdditiveBlending
    });
    this.bladeMesh = new THREE.Mesh(bladeGeo, bladeMat);
    this.bladeMesh.position.y = 1.0; // Pivot point at bottom
    this.weaponGroup.add(this.bladeMesh);

    // White Core of the blade
    const coreGeo = new THREE.BoxGeometry(0.04, 1.9, 0.2);
    const coreMat = new THREE.MeshBasicMaterial({ 
      color: 0xffffff,
      transparent: true,
      opacity: 0
    });
    this.bladeCore = new THREE.Mesh(coreGeo, coreMat);
    this.bladeCore.position.y = 1.0;
    this.weaponGroup.add(this.bladeCore);
    
    // Position weapon group to the side/hand position
    this.weaponGroup.position.set(0.6, 0.5, 0.2); 
    this.mesh.add(this.weaponGroup);

    // Energy Slash Effect (the visual trail)
    const slashGeo = new THREE.RingGeometry(this.attackRange * 0.6, this.attackRange * 1.5, 32, 1, 0, Math.PI * 1.0);
    const slashMat = new THREE.MeshBasicMaterial({ 
        color: 0x60a5fa, 
        transparent: true, 
        opacity: 0, 
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending 
    });
    this.slashMesh = new THREE.Mesh(slashGeo, slashMat);
    this.slashMesh.rotation.x = -Math.PI / 2;
    this.slashMesh.position.set(0, 0.7, 0);
    this.mesh.add(this.slashMesh);
    
    scene.add(this.mesh);
  }

  update(dt: number, game: any) {
    this.iframes = Math.max(0, this.iframes - dt);
    this.dashCdTimer = Math.max(0, this.dashCdTimer - dt);

    const frenzyMul = game.isFrenzy ? 1.25 : 1.0;
    const bodyMat = this.innerMesh.material as THREE.MeshStandardMaterial;
    const bladeMat = this.bladeMesh.material as THREE.MeshStandardMaterial;
    const coreMat = this.bladeCore.material as THREE.MeshBasicMaterial;

    // Movement logic supports keys + virtual analog vector
    let mx = 0, mz = 0;
    if (game.input.isDown("KeyA") || game.input.isDown("ArrowLeft")) mx -= 1; 
    if (game.input.isDown("KeyD") || game.input.isDown("ArrowRight")) mx += 1;
    if (game.input.isDown("KeyW") || game.input.isDown("ArrowUp")) mz -= 1; 
    if (game.input.isDown("KeyS") || game.input.isDown("ArrowDown")) mz += 1;
    
    let moveDir = new THREE.Vector3(mx, 0, mz);
    // Use virtual move vector if keys are not pressed
    if (moveDir.lengthSq() === 0 && game.input.moveVector.lengthSq() > 0) {
        moveDir.copy(game.input.moveVector);
    }

    if (moveDir.lengthSq() > 0) {
        if (moveDir.length() > 1) moveDir.normalize();
        this.facing.copy(moveDir);
        // +Z forward convention
        this.targetRotation = Math.atan2(this.facing.x, this.facing.z);
    }

    // Smooth body group rotation
    const angleDiff = this.targetRotation - this.mesh.rotation.y;
    const normalizedDiff = Math.atan2(Math.sin(angleDiff), Math.cos(angleDiff));
    this.mesh.rotation.y += normalizedDiff * (1.0 - Math.pow(0.0001, dt));

    if (game.input.pressed("KeyJ") || game.input.pressed("Space")) this._startAttack();
    if (game.input.pressed("KeyL") || game.input.pressed("ShiftLeft")) this._startDash(moveDir, game);
    if (game.input.pressed("KeyK") || game.input.pressed("KeyE")) this._triggerSpecial(game);

    if (this.dashState === 'dashing') {
      this.vel.copy(this.dashDir).multiplyScalar(this.dashDistance / this.dashDuration);
      this.dashTimer -= dt;
      this.ghostTimer -= dt;
      if (this.ghostTimer <= 0) { this._spawnGhost(game.scene, game.isFrenzy); this.ghostTimer = 0.015; }
      if (this.dashTimer <= 0) { this.dashState = 'ready'; }
    } else {
      if (moveDir.lengthSq() > 0) {
        const targetVel = moveDir.clone().multiplyScalar(this.moveSpeed * frenzyMul);
        this.vel.lerp(targetVel, 14.0 * dt);
      } else {
        this.vel.lerp(new THREE.Vector3(0,0,0), 16.0 * dt);
        if (this.vel.lengthSq() < 0.01) this.vel.set(0, 0, 0);
      }
    }

    const speedFactor = this.vel.length() / (this.moveSpeed * frenzyMul);
    this.bobTime += dt * (speedFactor * 10.0 + 1.0);
    
    // Animation resets and default states
    if (this.attackState === 'idle') {
      this.innerMesh.position.y = 0.7 + Math.sin(this.bobTime) * 0.05 * speedFactor;
      this.innerMesh.scale.set(1, 1, 1);
      this.innerMesh.rotation.set(0, 0, 0);
      this.weaponGroup.rotation.set(0, 0, 0);
      this.weaponGroup.position.set(0.6, 0.5, 0.2);
      bladeMat.opacity = 0;
      coreMat.opacity = 0;
      (this.slashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
    } else {
      this.attackTimer -= dt;
      const totalWindup = this.attackWindup * this.phantomBladeMod;
      
      if (this.attackState === 'windup') {
          const p = 1.0 - (this.attackTimer / totalWindup);
          // Coil body back: rotate character body away from swing
          this.innerMesh.rotation.y = -p * 0.9;
          this.innerMesh.rotation.x = p * 0.2; // Lean slightly back
          this.innerMesh.scale.set(1.1, 0.9, 1.1);
          
          // Pull weapon up and back to prepare the heavy swipe
          this.weaponGroup.position.set(0.6 - p * 0.2, 0.5 + p * 0.5, 0.2 - p * 0.4);
          this.weaponGroup.rotation.set(0.5, -p * 1.5, 0.4);
          
          // Manifest the energy blade
          bladeMat.opacity = p * 0.8;
          coreMat.opacity = p * 0.6;
          bladeMat.emissiveIntensity = 2 + p * 15;
          (this.slashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      } 
      else if (this.attackState === 'active') {
          const p = 1.0 - (this.attackTimer / this.attackActive);
          // Powerful forward snap
          const swingArc = Math.PI * 2.0;
          this.innerMesh.rotation.y = -0.9 + (p * 1.8);
          this.innerMesh.rotation.x = -0.15; // Lean into the swing
          this.innerMesh.scale.set(0.9, 1.2, 0.9);
          
          // Blade rotates from right to left in a large horizontal arc
          this.weaponGroup.rotation.y = -1.5 + (p * swingArc);
          this.weaponGroup.rotation.x = -0.4;
          this.weaponGroup.position.set(0.4, 0.6, 0.4);
          
          bladeMat.opacity = 1.0;
          coreMat.opacity = 1.0;
          bladeMat.emissiveIntensity = 30;
          
          // Sync energy slash trail
          const slashSweep = Math.PI * 1.2;
          this.slashMesh.rotation.z = (Math.PI * 0.5) - (slashSweep * 0.5) + (p * slashSweep);
          (this.slashMesh.material as THREE.MeshBasicMaterial).opacity = Math.sin(p * Math.PI) * 1.0;
      } 
      else if (this.attackState === 'recover') {
          const p = 1.0 - (this.attackTimer / this.attackRecovery);
          // Dissipate energy and return to rest
          const ease = 1.0 - p;
          this.innerMesh.rotation.y *= ease;
          this.innerMesh.rotation.x *= ease;
          this.weaponGroup.rotation.y *= ease;
          bladeMat.opacity = ease;
          coreMat.opacity = ease * 0.5;
          bladeMat.emissiveIntensity = 15 * ease;
          (this.slashMesh.material as THREE.MeshBasicMaterial).opacity = 0;
      }
      
      if (this.attackTimer <= 0) {
        if (this.attackState === 'windup') { this.attackState = 'active'; this.attackTimer = this.attackActive; }
        else if (this.attackState === 'active') { this.attackState = 'recover'; this.attackTimer = this.attackRecovery; }
        else { this.attackState = 'idle'; }
      }
    }

    this.pos.addScaledVector(this.vel, dt);
    game.resolveWorldCollisions(this);

    // Precise hit registration during active frames
    if (this.attackState === 'active') {
      if (game.playerMeleeHit(this, this._swingHitSet)) { 
          this.mana = Math.min(this.manaMax, this.mana + 5 * this.manaGainMul); 
          game.renderer.addShake(0.2);
          // Spawn impact sparks
          const impactPos = this.pos.clone().add(this.facing.clone().multiplyScalar(this.attackRange * 0.8));
          game.spawnParticles(impactPos, 0xffffff, 5, 5);
      }
    }

    this._updateWisps(dt, game);

    this.mesh.position.set(this.pos.x, 0, this.pos.z);
    bodyMat.opacity = (this.iframes > 0) ? 0.5 : 1.0;
    bodyMat.transparent = true;
    
    const manaReady = this.mana >= this.specialCost;
    if (game.isFrenzy) {
        bodyMat.emissive.setHex(0xff6600);
        bodyMat.emissiveIntensity = Math.max(bodyMat.emissiveIntensity, 0.5 + Math.sin(Date.now() * 0.02) * 0.5);
        bodyMat.color.setHex(0xffaa00);
    } else {
        bodyMat.color.setHex(0x3b82f6);
        if (this.attackState === 'idle') {
            bodyMat.emissiveIntensity = (manaReady ? 0.4 + Math.sin(Date.now() * 0.01) * 0.2 : 0);
            if (manaReady) bodyMat.emissive.setHex(0x3b82f6);
            else bodyMat.emissive.setHex(0xffffff);
        }
    }
  }

  private _updateWisps(dt: number, game: any) {
    if (this.orbitalWispsCount > this.wisps.length) {
      const geo = new THREE.IcosahedronGeometry(0.15, 0);
      const mat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, emissive: 0x60a5fa, emissiveIntensity: 2.0 });
      const wisp = new THREE.Mesh(geo, mat);
      game.scene.add(wisp);
      this.wisps.push(wisp);
    }

    const time = performance.now() * 0.003;
    const dist = 1.8;
    this.wisps.forEach((wisp, i) => {
        const angle = time + (i / this.wisps.length) * Math.PI * 2;
        const wx = this.pos.x + Math.cos(angle) * dist;
        const wz = this.pos.z + Math.sin(angle) * dist;
        wisp.position.set(wx, 0.7 + Math.sin(time * 2 + i) * 0.2, wz);
        wisp.rotation.y += dt * 5;
        
        for (const e of game.enemies) {
            if (!e.isSpawning && wisp.position.distanceTo(e.pos) < e.radius + 0.3) {
                e.takeDamage(game, 0.2, this.pos, 1.0);
                if (Math.random() < 0.1) game.spawnParticles(wisp.position, 0x60a5fa, 1, 3);
            }
        }
    });
  }

  private _startAttack() { 
    if (this.attackState === 'idle') { 
      this.attackState = 'windup'; 
      this.attackTimer = Math.max(0.01, this.attackWindup * this.phantomBladeMod); 
      this._swingHitSet.clear(); 
      sfx.playAttack(); 
    } 
  }
  
  private _startDash(dir: THREE.Vector3, game: any) { 
    if (this.dashCdTimer <= 0 && this.dashState !== 'dashing') { 
      this.dashState = 'dashing'; 
      this.dashTimer = this.dashDuration; 
      this.dashHitEnemies.clear();
      if (dir.lengthSq() > 0) this.dashDir.copy(dir).normalize();
      else this.dashDir.copy(this.facing).normalize();
      this.iframes = this.dashIframes; 
      this.dashCdTimer = this.dashCooldown; 
      sfx.playDash(); 

      if (this.phantomStep) {
          this._spawnDecoy(game);
      }
    } 
  }

  private _spawnDecoy(game: any) {
    const decoyGeo = new THREE.CapsuleGeometry(this.radius * 0.8, 0.5, 2, 8);
    const decoyMat = new THREE.MeshBasicMaterial({ color: 0x3b82f6, transparent: true, opacity: 0.6 });
    const decoy = new THREE.Mesh(decoyGeo, decoyMat);
    decoy.position.copy(this.pos); decoy.position.y = 0.7; decoy.rotation.copy(this.mesh.rotation);
    game.scene.add(decoy);
    
    let life = 1.0;
    const anim = (dt: number) => {
        life -= dt;
        if (life <= 0) { game.scene.remove(decoy); return; }
        decoyMat.opacity = life * 0.6;
        decoy.scale.setScalar(1 + (1 - life) * 0.5);
        
        for (const e of game.enemies) {
            if (!e.isSpawning && decoy.position.distanceTo(e.pos) < 3.0) {
                e.takeDamage(game, 0.5 * dt, decoy.position, 2);
            }
        }
    };
    const loopHook = setInterval(() => {
        anim(0.016);
        if (life <= 0) clearInterval(loopHook);
    }, 16);
  }

  private _triggerSpecial(game: any) {
    if (this.mana < this.specialCost) return;
    this.mana -= this.specialCost; 
    sfx.playSpecial(); 
    game.renderer.addShake(0.6);
    game.spawnShockwave(this.pos, game.isFrenzy ? 0xffaa00 : 0x3b82f6, 0.6);
    
    if (this.manaBloom) {
        this.hp = Math.min(this.hpMax, this.hp + 20); // Heals 20 Vitality
        game.spawnParticles(this.pos, 0x22c55e, 20, 5);
    }

    const specialRadius = 7.5; 
    const specialDamage = 15 * this.specialDamageMul;
    game.spawnParticles(this.pos, game.isFrenzy ? 0xffaa00 : 0x3b82f6, 60, 18);
    
    for (const e of [...game.enemies]) { 
        if (this.pos.distanceTo(e.pos) < specialRadius + e.radius) {
            e.takeDamage(game, specialDamage, this.pos, 15); 
        } 
    }
  }

  private _spawnGhost(scene: THREE.Scene, isFrenzy: boolean) {
    const ghost = this.innerMesh.clone(); 
    const mat = (ghost.material as THREE.MeshStandardMaterial).clone();
    ghost.material = mat;
    mat.transparent = true; mat.opacity = 0.4; 
    ghost.position.copy(this.pos); ghost.position.y = 0.7; ghost.rotation.copy(this.innerMesh.rotation);
    if (isFrenzy) { mat.color.setHex(0xffaa00); mat.emissive.setHex(0xff6600); mat.emissiveIntensity = 1.0; }
    scene.add(ghost);
    const start = performance.now();
    const anim = () => { 
        const elapsed = (performance.now()-start)/1000; 
        if(elapsed > 0.15) { scene.remove(ghost); return; } 
        mat.opacity = 0.4*(1-elapsed/0.15); 
        requestAnimationFrame(anim); 
    }; 
    anim();
  }

  dead = false;
}
