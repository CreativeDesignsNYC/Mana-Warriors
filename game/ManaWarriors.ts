
import * as THREE from 'three';
import { GAME_CONFIG } from '../config/game.json.ts';
import { RendererService, InputManager, TimeManager, createTextTexture } from '../engine/GameEngine';
import { Player } from '../entities/Player';
import { E1_Skitter, E2_Spearman, E3_Spitter, E4_VoidBeast, E5_Guardian, E6_Warlock, E7_Reaper, E8_Lightwisp, E9_StarSentry, M1_Sentinel, M2_Colossus, Boss1_Archon, Boss2_VoidQueen, Boss3_EternalKing, EnemyProjectile } from '../entities/enemies/EnemyClasses';
import { WaveSpawner } from '../systems/WaveSpawner';
import { loadRoom } from '../world/RoomFactory';
import { clampToCircle, resolveCircleOverlap, damagePlayer } from '../systems/CollisionCombat';
import { UpgradeDef, Hazard } from '../types';
import { sfx } from '../engine/AudioService';

export interface Particle { mesh: THREE.Mesh | THREE.Sprite; vel: THREE.Vector3; life: number; maxLife: number; isSprite?: boolean; }
export interface Pickup { mesh: THREE.Mesh; pos: THREE.Vector3; vel: THREE.Vector3; type: 'mana'; value: number; dead: boolean; light?: THREE.PointLight; }
export interface Shockwave { mesh: THREE.Mesh; life: number; maxLife: number; }
export interface FloatingText { sprite: THREE.Sprite; life: number; maxLife: number; vel: THREE.Vector3; }

export class ManaWarriors {
  public scene: THREE.Scene;
  public player: Player;
  public enemies: any[] = [];
  public projectiles: EnemyProjectile[] = [];
  public particles: Particle[] = [];
  public pickups: Pickup[] = [];
  public shockwaves: Shockwave[] = [];
  public floatingTexts: FloatingText[] = [];
  public ambientParticles: any[] = [];
  public hazards: Hazard[] = [];
  public obstacles: any[] = [];
  public foliage: any[] = [];
  public room: any = null;
  public waveSpawner: WaveSpawner | null = null;
  public score = 0;
  public lives = 3;
  public time = new TimeManager();
  public stageIndex = 0;
  public loopCount = 1;
  public roomName = "";
  public roomNarrative = "";
  public pauseWorld = false;
  public isVictory = false;
  public activeUpgrades: Record<string, number> = {};
  public currentUpgradeChoices: UpgradeDef[] = [];

  public comboMultiplier = 1;
  private killsThisCombo = 0;
  private comboTimer = 0;
  private damageFlashT = 0;
  private uiUpdateTimer = 0;
  private stormTimer = 0;
  private footstepTimer = 0;
  private hazardTimer = 0;
  public isFrenzy = false;

  constructor(public renderer: RendererService, public input: InputManager, private onUIUpdate: (state: any) => void) {
    this.scene = renderer.scene;
    this.player = new Player(this.scene, GAME_CONFIG.player);
    this._loadStageNode(GAME_CONFIG.stageChain[this.stageIndex]);
  }

  private _loadStageNode(node: { type: string, id: string }) {
    this._clearScene();
    this.player.pos.set(0, 0, 0);
    this.player.vel.set(0, 0, 0);
    this.player.dashState = 'ready';
    this.player.attackState = 'idle';
    this.player.mana = 0;
    const roomDef = GAME_CONFIG.rooms[node.id];
    this.roomName = roomDef.name;
    this.roomNarrative = roomDef.narrative;
    loadRoom(this, roomDef);
    this.waveSpawner = new WaveSpawner(roomDef);
    this.waveSpawner.start();
    this._spawnAmbientParticles(roomDef.radius);
    this.comboMultiplier = 1; this.killsThisCombo = 0; this.comboTimer = 0;
    this.pauseWorld = false; this.stormTimer = 0; this.isFrenzy = false; this.hazardTimer = 5.0;
    this._updateUI(true); 
  }

  private _clearScene() {
    this.enemies.forEach(e => this.scene.remove(e.mesh));
    this.projectiles.forEach(p => this.scene.remove(p.mesh));
    this.pickups.forEach(p => { this.scene.remove(p.mesh); if(p.light) this.scene.remove(p.light); });
    this.shockwaves.forEach(s => this.scene.remove(s.mesh));
    this.floatingTexts.forEach(t => this.scene.remove(t.sprite));
    this.foliage.forEach(f => this.scene.remove(f.mesh));
    this.ambientParticles.forEach(p => this.scene.remove(p.mesh));
    this.hazards.forEach(h => this.scene.remove(h.mesh));
    this.enemies = []; this.projectiles = []; this.pickups = []; 
    this.shockwaves = []; this.floatingTexts = []; this.foliage = [];
    this.ambientParticles = []; this.hazards = [];
  }

  update(dt: number) {
    this.renderer.update(dt, this.player.pos);
    if (this.damageFlashT > 0) this.damageFlashT -= dt;
    if (this.pauseWorld || (this.isVictory && this.player.hp > 0)) { this._updateUI(); return; }
    
    const scaledDt = this.time.scaleDt(dt);
    const oldHp = this.player.hp;
    
    // Updates
    this.player.update(dt, this); 

    if (scaledDt > 0) {
      this._animateEnvironment(scaledDt);
      this._updateUpgradesLogic(scaledDt);
      this._updateFootsteps(scaledDt);
      this._updateFloatingTexts(scaledDt);
      this._updateAmbientParticles(scaledDt);
      this._updateHazards(scaledDt);

      this.comboTimer = Math.max(0, this.comboTimer - scaledDt);
      if (this.comboTimer <= 0 && this.comboMultiplier > 1) { 
          sfx.playComboBreak();
          this.comboMultiplier = 1; this.killsThisCombo = 0; this.isFrenzy = false; 
      }
      
      if (this.comboMultiplier >= 5 && !this.isFrenzy) { 
          this.isFrenzy = true; 
          sfx.playUpgrade(); 
          this.renderer.addShake(0.3); 
      }
      
      this.enemies.forEach(e => e.update(scaledDt, this));
      this.projectiles.forEach(p => p.update(scaledDt, this));
      this._updateParticles(scaledDt);
      this._updatePickups(scaledDt);
      this._updateShockwaves(scaledDt);
      if (this.waveSpawner) this.waveSpawner.update(scaledDt, this);
      this._cleanup();
    }

    // CHECK FOR PLAYER DAMAGE AFTER ALL SOURCE UPDATES
    // Previously this was at the top, so it missed enemy contact damage in the current frame
    if (this.player.hp < oldHp) { 
      this.renderer.addShake(0.4);
      this.damageFlashT = 0.2; 
      if (this.comboMultiplier > 1) sfx.playComboBreak();
      this.comboMultiplier = 1; this.killsThisCombo = 0; this.comboTimer = 0; 
      this.isFrenzy = false; this._updateUI(true); 
    }

    // Handle Life Loss
    if (this.player.hp <= 0 && this.lives > 0) {
      this.lives--;
      if (this.lives > 0) {
        this._respawnPlayer();
      }
    }

    this.input.consume();
    this._updateUI();
  }

  private _respawnPlayer() {
    this.player.hp = this.player.hpMax;
    this.player.pos.set(0, 0, 0);
    this.player.vel.set(0, 0, 0);
    this.player.iframes = 2.0;
    this.renderer.addShake(0.8);
    sfx.playUpgrade();
    this.spawnShockwave(new THREE.Vector3(0,0,0), 0xffffff, 0.8);
    this.spawnParticles(new THREE.Vector3(0,0,0), 0xffffff, 50, 15);
    this.projectiles.forEach(p => { if (p.pos.length() < 5) p.dead = true; });
  }

  private _updateHazards(dt: number) {
    this.hazardTimer -= dt;
    if (this.hazardTimer <= 0) {
        this.hazardTimer = 4.0 + Math.random() * 4.0;
        this.spawnHazard();
    }
    for (let i = this.hazards.length - 1; i >= 0; i--) {
        const h = this.hazards[i];
        h.life -= dt;
        const progress = 1 - (h.life / h.maxLife);
        h.mesh.scale.setScalar(h.radius * (1 + Math.sin(Date.now() * 0.002) * 0.1));
        (h.mesh.material as THREE.MeshBasicMaterial).opacity = Math.min(0.4, (1.0 - progress) * 0.5);
        if (h.pos.distanceTo(this.player.pos) < h.radius) {
            damagePlayer(this, 12); 
        }
        for (const e of this.enemies) {
            if (!e.isSpawning && h.pos.distanceTo(e.pos) < h.radius + e.radius) {
                e.takeDamage(this, dt * 10.0, h.pos, 0);
            }
        }
        if (h.life <= 0) {
            this.scene.remove(h.mesh);
            this.hazards.splice(i, 1);
        }
    }
  }

  public spawnHazard() {
    if (!this.room) return;
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * this.room.radius * 0.8;
    const pos = new THREE.Vector3(Math.cos(angle) * dist, 0, Math.sin(angle) * dist);
    const radius = 1.5 + Math.random() * 2.5;
    const life = 5.0 + Math.random() * 5.0;
    const types: ('poison' | 'void' | 'fire' | 'lava')[] = ['poison', 'void', 'fire', 'lava'];
    const type = types[Math.floor(Math.random() * types.length)];
    let color = 0x00ff00;
    if (type === 'void') color = 0x4c1d95;
    else if (type === 'fire') color = 0xff4400;
    else if (type === 'lava') color = 0xff0000;
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, side: THREE.DoubleSide }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.04, pos.z);
    mesh.scale.setScalar(radius);
    this.scene.add(mesh);
    this.hazards.push({ pos, radius, type, life, maxLife: life, mesh });
  }

  private _spawnAmbientParticles(radius: number) {
      const color = this.room?.theme?.ring || 0x3b82f6;
      for (let i = 0; i < 40; i++) {
          const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3 }));
          const pos = new THREE.Vector3((Math.random()-0.5)*radius*2, Math.random()*5, (Math.random()-0.5)*radius*2);
          mesh.position.copy(pos); this.scene.add(mesh);
          this.ambientParticles.push({ mesh, pos, vel: new THREE.Vector3((Math.random()-0.5)*1, (Math.random()-0.5)*1, (Math.random()-0.5)*1), radius });
      }
  }

  private _updateAmbientParticles(dt: number) {
      for (const p of this.ambientParticles) {
          p.pos.addScaledVector(p.vel, dt);
          if (p.pos.y < 0) p.pos.y = 5; if (p.pos.y > 5) p.pos.y = 0;
          const d = Math.hypot(p.pos.x, p.pos.z); if (d > p.radius) { p.pos.x *= -0.95; p.pos.z *= -0.95; }
          p.mesh.position.copy(p.pos); p.mesh.rotation.x += dt; p.mesh.rotation.y += dt;
      }
  }

  private _updateUpgradesLogic(dt: number) {
    if (this.activeUpgrades['storm_call']) {
      this.stormTimer -= dt;
      if (this.stormTimer <= 0) {
        this.stormTimer = 3.0 / this.activeUpgrades['storm_call'];
        if (this.enemies.length > 0) {
          const target = this.enemies[Math.floor(Math.random() * this.enemies.length)];
          this._triggerLightning(target);
        }
      }
    }
  }

  private _triggerLightning(target: any) {
    this.spawnShockwave(target.pos, 0x00ffff, 0.4); this.spawnParticles(target.pos, 0x00ffff, 15, 10);
    target.takeDamage(this, 2 * (this.activeUpgrades['storm_call'] || 1), this.player.pos, 5);
    const geo = new THREE.CylinderGeometry(0.05, 0.2, 10), mat = new THREE.MeshBasicMaterial({ color: 0x00ffff, transparent: true, opacity: 0.8 });
    const beam = new THREE.Mesh(geo, mat); beam.position.copy(target.pos).add(new THREE.Vector3(0, 5, 0)); this.scene.add(beam);
    setTimeout(() => this.scene.remove(beam), 100);
  }

  private _updateFootsteps(dt: number) {
    const isMoving = this.player.vel.lengthSq() > 1;
    if (isMoving || this.player.dashState === 'dashing') {
      this.footstepTimer -= dt;
      if (this.footstepTimer <= 0) {
        this.footstepTimer = this.isFrenzy ? 0.05 : 0.12;
        let color = 0x555555;
        if (this.isFrenzy) color = 0xffaa00;
        else if (this.room?.biome === 'beach') color = 0xd4d4d8;
        else if (this.room?.biome === 'jungle') color = 0x14532d;
        else if (this.room?.biome === 'volcanic') color = 0x44403c;
        this.spawnParticles(this.player.pos, color, this.isFrenzy ? 3 : 2, this.isFrenzy ? 3 : 1);
      }
    }
  }

  private _animateEnvironment(dt: number) {
    const time = performance.now() * 0.005, playerNearbyRange = 3.0;
    for (const f of this.foliage) {
        const d = this.player.pos.distanceTo(f.pos);
        const intensity = Math.max(0, 1.0 - d/playerNearbyRange);
        f.mesh.rotation.z = Math.sin(time * 2 + f.pos.x) * 0.1 + intensity * 0.4;
        f.mesh.scale.set(1.0 - intensity * 0.2, 1.0 + intensity * 0.1, 1.0 - intensity * 0.2);
    }
    for (const o of this.obstacles) {
      if (o.isFloor) continue;
      const dist = this.player.pos.distanceTo(o.pos || new THREE.Vector3(0,0,0)), reaction = dist < playerNearbyRange ? (1.0 - dist/playerNearbyRange) : 0;
      if (o.isCrystal) { 
        o.mesh.rotation.y += dt * (1 + reaction * 5); o.mesh.position.y = o.radius + Math.sin(time) * 0.2 + reaction * 0.5; 
        o.mesh.scale.setScalar(1.0 + reaction * 0.2); o.mesh.material.emissiveIntensity = 0.5 + reaction * 2;
        if(o.light) o.light.intensity = 0.8 + reaction * 3;
      }
      if (o.isTrap) this._updateTrap(o, dt);
    }
  }

  private _updateTrap(o: any, dt: number) {
    o.timer -= dt;
    if (o.state === 'idle' && o.timer <= 0) { o.state = 'warning'; o.timer = 0.6; o.mesh.material.color.setHex(0xffaa00); }
    else if (o.state === 'warning' && o.timer <= 0) { 
      o.state = 'active'; o.timer = 0.5; o.mesh.material.color.setHex(0xff0000); sfx.playTrap();
      const spikes = new THREE.Group();
      for(let i=0; i<5; i++) {
        const spike = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.8, 8), new THREE.MeshStandardMaterial({color: 0x888888}));
        spike.position.set((Math.random()-0.5)*o.radius*1.8, 0.4, (Math.random()-0.5)*o.radius*1.8);
        spikes.add(spike);
      }
      o.spikes = spikes; o.mesh.add(spikes);
    }
    else if (o.state === 'active') {
       if (this.player.pos.distanceTo(o.pos) < o.radius) damagePlayer(this, 25);
       if (o.timer <= 0) { o.state = 'idle'; o.timer = 1.5 + Math.random(); o.mesh.material.color.setHex(0x331111); o.mesh.remove(o.spikes); }
    }
  }

  private _updatePickups(dt: number) {
    for (const p of this.pickups) {
      const dist = p.pos.distanceTo(this.player.pos);
      if (dist < this.player.magnetRange) {
        const toPlayer = this.player.pos.clone().sub(p.pos).normalize();
        const force = (1.0 - dist / this.player.magnetRange) * 280; 
        p.vel.addScaledVector(toPlayer, force * dt);
      }
      p.vel.multiplyScalar(0.85); p.pos.addScaledVector(p.vel, dt); p.mesh.position.copy(p.pos); 
      p.mesh.position.y = 0.5 + Math.sin(Date.now()*0.01 + p.pos.x)*0.1; p.mesh.rotation.y += dt * 8;
      if (p.light) p.light.position.copy(p.pos).y += 0.5;
      if (dist < 0.6) { 
        if (dist < 0.4) {
            if(p.type==='mana') { this.player.mana = Math.min(this.player.manaMax, this.player.mana + p.value * this.player.manaGainMul); sfx.playManaGain(); this.spawnShockwave(p.pos, 0x3b82f6, 0.2); } 
            p.dead = true; 
        }
      }
    }
    this.pickups = this.pickups.filter(p => { if(p.dead) { this.scene.remove(p.mesh); if(p.light) this.scene.remove(p.light); } return !p.dead; });
  }

  private _updateShockwaves(dt: number) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const s = this.shockwaves[i]; s.life -= dt;
      if (s.life <= 0) { this.scene.remove(s.mesh); this.shockwaves.splice(i, 1); continue; }
      const progress = 1 - (s.life / s.maxLife), scale = 1 + progress * 8;
      s.mesh.scale.set(scale, scale, 1); (s.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - progress) * 0.5;
    }
  }

  private _updateFloatingTexts(dt: number) {
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const t = this.floatingTexts[i]; t.life -= dt;
      if (t.life <= 0) { this.scene.remove(t.sprite); this.floatingTexts.splice(i, 1); continue; }
      const progress = 1 - (t.life / t.maxLife); t.sprite.position.addScaledVector(t.vel, dt);
      t.sprite.material.opacity = 1.0 - progress; const scale = (1.0 - progress * 0.2) * 2.0;
      t.sprite.scale.set(scale * 2, scale, 1);
    }
  }

  public spawnFloatingText(pos: THREE.Vector3, text: string, color: number) {
    const hex = '#' + color.toString(16).padStart(6, '0'), texture = createTextTexture(text, hex);
    const mat = new THREE.SpriteMaterial({ map: texture, transparent: true });
    const sprite = new THREE.Sprite(mat); sprite.position.copy(pos).y += 1.5; sprite.scale.set(4, 2, 1);
    this.scene.add(sprite);
    this.floatingTexts.push({ sprite, life: 0.8, maxLife: 0.8, vel: new THREE.Vector3((Math.random()-0.5)*1.5, 3.0, (Math.random()-0.5)*1.5) });
  }

  public spawnShockwave(pos: THREE.Vector3, color: number = 0xffffff, duration: number = 0.4) {
    const geo = new THREE.RingGeometry(0.5, 0.6, 24), mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat); mesh.position.set(pos.x, 0.1, pos.z); mesh.rotation.x = -Math.PI / 2; this.scene.add(mesh);
    this.shockwaves.push({ mesh, life: duration, maxLife: duration });
  }

  public spawnPickup(pos: THREE.Vector3, type: 'mana', value: number) {
    const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 2.0 }));
    mesh.position.copy(pos); this.scene.add(mesh);
    let light: THREE.PointLight | undefined; if (this.pickups.length < 15) { light = new THREE.PointLight(0x3b82f6, 1, 3); light.position.copy(pos); this.scene.add(light); }
    this.pickups.push({ mesh, pos: pos.clone(), vel: new THREE.Vector3((Math.random()-0.5)*15, 8, (Math.random()-0.5)*15), type, value, dead: false, light });
  }

  public spawnChest(pos: THREE.Vector3) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1, 1.2), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.2 }));
    mesh.position.set(pos.x, 0.5, pos.z); this.scene.add(mesh);
    this.obstacles.push({ pos: pos.clone(), radius: 0.8, mesh, isChest: true, hp: 1 });
  }

  private _updateUI(force = false) {
    this.uiUpdateTimer -= 0.00833; if (this.uiUpdateTimer > 0 && !force) return;
    this.uiUpdateTimer = 0.033; 
    let boss = null;
    for (const e of this.enemies) {
        if(e.isBoss) { 
            let name = "SENTINEL";
            if (e instanceof Boss1_Archon) name = "ARCHON OF THE VOID"; if (e instanceof M2_Colossus) name = "THE VOID COLOSSUS";
            if (e instanceof Boss2_VoidQueen) name = "THE VOID QUEEN"; if (e instanceof Boss3_EternalKing) name = "THE ETERNAL KING";
            boss = { name, hp: e.hp, hpMax: e.maxHp }; break; 
        }
    }
    this.onUIUpdate({ 
        hp: this.player.hp, hpMax: this.player.hpMax, mana: this.player.mana, manaMax: this.player.manaMax, 
        specialCost: this.player.specialCost, score: this.score, lives: this.lives, loop: this.loopCount, 
        combo: this.comboMultiplier, roomName: this.roomName, roomNarrative: this.roomNarrative, 
        isPaused: this.pauseWorld, isVictory: this.isVictory, damageFlash: this.damageFlashT > 0, boss, 
        upgrades: this.activeUpgrades, upgradeChoices: this.currentUpgradeChoices, isFrenzy: this.isFrenzy
    });
  }

  private _updateParticles(dt: number) {
    for (let i = this.particles.length-1; i>=0; i--) {
      const p = this.particles[i]; p.life -= dt;
      if (p.life <= 0) { this.scene.remove(p.mesh); this.particles.splice(i, 1); continue; }
      p.mesh.position.addScaledVector(p.vel, dt); if (!p.isSprite) p.vel.y -= 30*dt;
      if (p.mesh.position.y < 0.1) { p.mesh.position.y = 0.1; p.vel.y *= -0.3; }
      const s = p.life/p.maxLife; p.mesh.scale.set(s,s,s);
    }
  }

  public spawnParticles(pos: THREE.Vector3, color: number, count: number, speed=8) {
    for (let i=0; i<count; i++) {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(0.1,0.1,0.1), new THREE.MeshBasicMaterial({color}));
      mesh.position.copy(pos).y += 0.4;
      const vel = new THREE.Vector3((Math.random()-0.5)*speed, Math.random()*speed+4, (Math.random()-0.5)*speed);
      this.particles.push({ mesh, vel, life: 0.3+Math.random()*0.3, maxLife: 0.6 }); this.scene.add(mesh);
    }
  }

  resolveWorldCollisions(entity: any) {
    if (this.room?.shape === "circle") clampToCircle(entity.pos, this.room.radius);
    const pushMult = entity instanceof Player ? 0.3 : 1.0; 
    for (const o of this.obstacles) { if(o.pos) { const push = resolveCircleOverlap(entity.pos, entity.radius, o.pos, o.radius); if(push) entity.pos.add(push.multiplyScalar(pushMult)); } }
  }

  playerMeleeHit(player: Player, hitSet: Set<any>, isEcho = false) {
    const isDashAttack = player.dashState === 'dashing', damage = isEcho ? player.attackDamage * 0.5 : player.attackDamage;
    let hitSomethingSolid = false;
    for (let i = this.foliage.length - 1; i >= 0; i--) {
        const f = this.foliage[i], dist = f.pos.distanceTo(player.pos);
        if (dist < player.attackRange + 0.5) {
            const dot = f.pos.clone().sub(player.pos).normalize().dot(player.facing);
            if (dot > 0.1 || dist < 1.0) { 
              this.spawnParticles(f.pos, 0x22c55e, 5, 3); 
              this.scene.remove(f.mesh); 
              this.foliage.splice(i, 1); 
            }
        }
    }
    for (const e of this.enemies) {
        if (e.isSpawning || hitSet.has(e)) continue;
        const toEnemy = e.pos.clone().sub(player.pos), dist = toEnemy.length();
        // ADJUSTED HITBOX: Using attackRange * 1.2 to better match the visual energy blade scale
        const range = isDashAttack ? player.attackRange * 1.5 : (player.attackRange * 1.2) + e.radius;
        if (dist < range) {
          const dot = toEnemy.normalize().dot(player.facing), isExtremeClose = dist < player.radius + e.radius + 0.5;
          if (isDashAttack || dot > 0.1 || isExtremeClose) {
            e.takeDamage(this, damage, player.pos, player.attackKnockback); 
            this.spawnFloatingText(e.pos, `-${damage.toFixed(1)}`, this.isFrenzy ? 0xffaa00 : 0x3b82f6); 
            hitSet.add(e);
            hitSomethingSolid = true; 
          }
        }
    }
    for (let i = this.obstacles.length-1; i>=0; i--) {
      const o = this.obstacles[i];
      if (hitSet.has(o)) continue;
      if (o.isCrystal || o.isChest || o.isStructure) {
        const toObj = o.pos.clone().sub(player.pos), dist = toObj.length();
        if (dist < player.attackRange + o.radius) {
            const dot = toObj.normalize().dot(player.facing);
            if (dot > 0.1 || dist < player.radius + o.radius + 0.5) {
                if (o.hp !== undefined) {
                    o.hp -= damage; 
                    if (o.hp <= 0) { 
                      this.scene.remove(o.mesh); if(o.light) this.scene.remove(o.light); this.obstacles.splice(i, 1);
                      if (o.isChest) { sfx.playChest(); for(let j=0; j<20; j++) this.spawnPickup(o.pos, 'mana', 10); this.score += 500; }
                      else for(let j=0; j<8; j++) this.spawnPickup(o.pos, 'mana', 10);
                    }
                }
                hitSet.add(o);
                hitSomethingSolid = true;
            }
        }
      }
    }
    return hitSomethingSolid;
  }

  spawnEnemy(type: string, pos: THREE.Vector3) {
    const def = {...GAME_CONFIG.enemies[type]}; if(!def) return;
    def.hp *= Math.pow(1.5, this.loopCount-1); def.speed *= Math.pow(1.1, this.loopCount-1);
    let e: any = null;
    if (type === "E1_Skitter") e = new E1_Skitter(this.scene, def, pos);
    else if (type === "E2_Spearman") e = new E2_Spearman(this.scene, def, pos);
    else if (type === "E3_Spitter") e = new E3_Spitter(this.scene, def, pos);
    else if (type === "E4_VoidBeast") e = new E4_VoidBeast(this.scene, def, pos);
    else if (type === "E5_Guardian") e = new E5_Guardian(this.scene, def, pos);
    else if (type === "E6_Warlock") e = new E6_Warlock(this.scene, def, pos);
    else if (type === "E7_Reaper") e = new E7_Reaper(this.scene, def, pos);
    else if (type === "E8_Lightwisp") e = new E8_Lightwisp(this.scene, def, pos);
    else if (type === "E9_StarSentry") e = new E9_StarSentry(this.scene, def, pos);
    else if (type === "M1_Sentinel") e = new M1_Sentinel(this.scene, def, pos);
    else if (type === "M2_Colossus") e = new M2_Colossus(this.scene, def, pos);
    else if (type === "Boss1_Archon") e = new Boss1_Archon(this.scene, def, pos);
    else if (type === "Boss2_VoidQueen") e = new Boss2_VoidQueen(this.scene, def, pos);
    else if (type === "Boss3_EternalKing") e = new Boss3_EternalKing(this.scene, def, pos);
    if(e) this.enemies.push(e);
  }

  spawnProjectile(pos: THREE.Vector3, vel: THREE.Vector3, damage: number = 10) { this.projectiles.push(new EnemyProjectile(this.scene, pos.clone(), vel, damage)); }

  onRoomCleared() {
    this.pauseWorld = true; const pool = [...GAME_CONFIG.upgrades]; this.currentUpgradeChoices = [];
    for (let i = 0; i < 3; i++) if (pool.length > 0) this.currentUpgradeChoices.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
    this.onUIUpdate({ isPaused: true, showRoomClear: true }); sfx.playUpgrade();
    setTimeout(() => { this.onUIUpdate({ showRoomClear: false, showUpgrades: true }); }, 1800);
  }

  applyUpgrade(u: UpgradeDef) {
    const p = this.player, e = u.effects;
    if (e.attackDamageMul) p.attackDamage *= e.attackDamageMul; if (e.moveSpeedMul) p.moveSpeed *= e.moveSpeedMul;
    if (e.dashCooldownMul) p.dashCooldown *= e.dashCooldownMul; if (e.hpMaxAdd) { p.hpMax += e.hpMaxAdd; p.hp = Math.min(p.hp+e.hpMaxAdd, p.hpMax); }
    if (e.healPerKill) p.healPerKill += e.healPerKill; if (e.manaGainMul) p.manaGainMul *= e.manaGainMul;
    if (e.specialDamageMul) p.specialDamageMul *= e.specialDamageMul; if (e.magnetRangeAdd) p.magnetRange += e.magnetRangeAdd;
    if (e.echoStrike) p.echoStrike = true; if (e.dashTrail) p.dashTrail = true;
    if (e.dashStrike) p.dashStrikeDamage = (p.dashStrikeDamage || 0) + e.dashStrike;
    if (e.manaBloom) p.manaBloom = true; if (e.phantomBlade) p.phantomBladeMod *= e.phantomBlade;
    if (e.orbitalWisps) p.orbitalWispsCount += e.orbitalWisps;
    if (e.phantomStep) p.phantomStep = true;
    this.activeUpgrades[u.id] = (this.activeUpgrades[u.id] || 0) + 1; this.currentUpgradeChoices = [];
    this.pauseWorld = false; sfx.playUpgrade();
    if (this.stageIndex >= GAME_CONFIG.stageChain.length - 1) this.isVictory = true; 
    else { this.stageIndex++; this._loadStageNode(GAME_CONFIG.stageChain[this.stageIndex]); }
  }

  continueGame() { this.isVictory = false; this.loopCount++; this.stageIndex = 0; this._loadStageNode(GAME_CONFIG.stageChain[0]); }

  private _cleanup() {
    this.projectiles = this.projectiles.filter(p => { if(p.dead) this.scene.remove(p.mesh); return !p.dead; });
    this.enemies = this.enemies.filter(e => {
      if (!e.dead) return true;
      const type = e.constructor.name; let val = 10, color = 0xef4444, mana = 10;
      if (type === 'E2_Spearman') { val = 25; color = 0xf97316; mana = 15; }
      else if (type === 'E3_Spitter') { val = 30; color = 0xa855f7; mana = 15; }
      else if (type === 'E4_VoidBeast') { val = 40; color = 0x4c1d95; mana = 30; }
      else if (type === 'E5_Guardian') { val = 50; color = 0x34d399; mana = 40; }
      else if (type === 'E6_Warlock') { val = 60; color = 0xd946ef; mana = 40; }
      else if (type === 'E7_Reaper') { val = 45; color = 0x18181b; mana = 30; }
      else if (type === 'E8_Lightwisp') { val = 35; color = 0xffffff; mana = 20; }
      else if (type === 'E9_StarSentry') { val = 70; color = 0x38bdf8; mana = 50; }
      else if (type === 'M1_Sentinel') { val = 500; color = 0xffd700; mana = 100; this.time.addHitstop(0.12); this.time.setDilation(0.1); }
      else if (type === 'M2_Colossus') { val = 800; color = 0x7c3aed; mana = 150; this.time.addHitstop(0.15); this.time.setDilation(0.1); }
      if (e.isElite || e.isBoss) { this.time.setDilation(0.2); this.renderer.addShake(e.isBoss ? 0.8 : 0.4); } 
      this.killsThisCombo++; if (this.killsThisCombo >= GAME_CONFIG.scoring.combo.killsPerStep) { this.comboMultiplier = Math.min(GAME_CONFIG.scoring.combo.maxMultiplier, this.comboMultiplier + 1); this.killsThisCombo = 0; }
      this.comboTimer = 5.0; this.score += val * this.loopCount * this.comboMultiplier; 
      this.spawnParticles(e.pos, color, e.isElite?30:15, e.isElite?12:10); if (mana > 0) this.spawnPickup(e.pos, 'mana', e.isElite?mana*3:mana);
      if (this.player.healPerKill > 0) this.player.hp = Math.min(this.player.hpMax, this.player.hp + this.player.healPerKill);
      this.scene.remove(e.mesh); return false;
    });
  }
}
