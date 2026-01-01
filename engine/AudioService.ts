
export class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private enabled = false;

  init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.connect(this.ctx.destination);
    this.masterGain.gain.value = 0.3;
    this.enabled = true;
  }

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number, slide: number = 0) {
    if (!this.ctx || !this.masterGain || !this.enabled) return;
    
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    
    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    if (slide !== 0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freq + slide), this.ctx.currentTime + duration);
    }
    
    gain.gain.setValueAtTime(volume, this.ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);
    
    osc.connect(gain);
    gain.connect(this.masterGain);
    
    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  playAttack() { this.playTone(150, 'square', 0.1, 0.2, 300); }
  playDash() { this.playTone(600, 'sine', 0.15, 0.1, -400); }
  playHit() { this.playTone(100, 'sawtooth', 0.08, 0.3, -50); }
  playEnemyDeath() { this.playTone(80, 'sawtooth', 0.3, 0.2, -40); }
  playBossDeath() { this.playTone(60, 'sawtooth', 1.0, 0.4, -50); }
  playUpgrade() {
    this.playTone(440, 'sine', 0.1, 0.2, 440);
    setTimeout(() => this.playTone(880, 'sine', 0.2, 0.2, 220), 100);
  }
  playHurt() { this.playTone(200, 'triangle', 0.2, 0.4, -150); }
  playManaGain() { this.playTone(800, 'sine', 0.05, 0.1, 400); }
  playComboBreak() { this.playTone(150, 'sine', 0.4, 0.1, -100); }
  playHeartbeat() { this.playTone(40, 'sine', 0.2, 0.15, 20); }
  playSpecial() { 
    this.playTone(100, 'square', 0.5, 0.6, 1200);
    this.playTone(50, 'sawtooth', 0.5, 0.4, 100);
  }
  playChest() { this.playTone(300, 'triangle', 0.4, 0.3, 300); }
  playTrap() { this.playTone(50, 'square', 0.2, 0.2, 100); }
}

export const sfx = new AudioService();
