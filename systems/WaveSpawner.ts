
import * as THREE from 'three';
import { RoomDef } from '../types';

export class WaveSpawner {
  public waveIndex = 0;
  public active = false;
  private queue: { t: number, enemyType: string }[] = [];
  private _waveScheduled = false;

  constructor(private roomDef: RoomDef) {}

  start() {
    this.waveIndex = 0;
    this.active = true;
    this._waveScheduled = false;
  }

  update(dt: number, game: any) {
    if (!this.active) return;
    if (!this._waveScheduled) this._scheduleCurrentWave(game);

    for (let i = this.queue.length - 1; i >= 0; i--) {
      const ev = this.queue[i];
      ev.t -= dt;
      if (ev.t <= 0) {
        const pos = this.getSafeSpawnPoint(game, game.player.pos);
        game.spawnEnemy(ev.enemyType, pos);
        this.queue.splice(i, 1);
      }
    }

    if (this.queue.length === 0 && game.enemies.length === 0) {
      this.waveIndex++;
      this._waveScheduled = false;
      if (this.waveIndex >= this.roomDef.waves.length) {
        this.active = false;
        game.onRoomCleared();
      }
    }
  }

  private _scheduleCurrentWave(game: any) {
    const wave = this.roomDef.waves[this.waveIndex];
    if (!wave) return;
    
    if (wave.hasChest) {
        game.spawnChest(this.getSafeSpawnPoint(game, game.player.pos));
    }

    for (const s of wave.spawns) {
      const burst = s.burst ?? 1;
      const interval = s.interval ?? 0;
      const perBurst = Math.ceil(s.count / burst);
      let spawned = 0;
      for (let b = 0; b < burst; b++) {
        const delay = b * interval;
        for (let k = 0; k < perBurst && spawned < s.count; k++) {
          this.queue.push({ t: delay, enemyType: s.type });
          spawned++;
        }
      }
    }
    this._waveScheduled = true;
  }

  private getSafeSpawnPoint(game: any, playerPos: THREE.Vector3) {
    const r = game.room.radius;
    for (let i = 0; i < 30; i++) {
      const p = game.room.randomPerimeterPoint();
      if (p.distanceTo(playerPos) > 7.0) return p;
    }
    return game.room.farthestPerimeterPointFrom(playerPos);
  }
}
