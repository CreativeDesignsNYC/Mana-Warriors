
import * as THREE_LIB from 'three';

export class InputManager {
  private keys = new Set<string>();
  private downBuffer = new Set<string>();
  public moveVector = new THREE_LIB.Vector3(0, 0, 0);

  constructor() {
    window.addEventListener("keydown", (e) => {
      if (!this.keys.has(e.code)) this.downBuffer.add(e.code);
      this.keys.add(e.code);
    }, { passive: true });
    
    window.addEventListener("keyup", (e) => {
      this.keys.delete(e.code);
    }, { passive: true });
    
    window.addEventListener("contextmenu", (e) => e.preventDefault());
  }

  // Support for virtual UI buttons
  public setKey(code: string, isDown: boolean) {
    if (isDown) {
      if (!this.keys.has(code)) this.downBuffer.add(code);
      this.keys.add(code);
    } else {
      this.keys.delete(code);
    }
  }

  consume() { 
    this.downBuffer.clear(); 
  }

  isDown(code: string) { return this.keys.has(code); }
  pressed(code: string) { return this.downBuffer.has(code); }
}

export class TimeManager {
  public hitstop = 0;
  public dilation = 1.0; // Global time multiplier for slow-mo effects

  scaleDt(dt: number) {
    if (this.hitstop > 0) {
      this.hitstop -= dt;
      return 0;
    }
    // Smoothly return dilation to 1.0
    if (this.dilation < 1.0) {
        this.dilation = THREE_LIB.MathUtils.lerp(this.dilation, 1.0, 5.0 * dt);
        if (this.dilation > 0.99) this.dilation = 1.0;
    }
    return dt * this.dilation;
  }

  addHitstop(s: number) { this.hitstop = Math.max(this.hitstop, s); }
  setDilation(val: number) { this.dilation = val; }
}

export class RendererService {
  public scene: THREE_LIB.Scene;
  public camera: THREE_LIB.OrthographicCamera;
  public renderer: THREE_LIB.WebGLRenderer;
  private shakeIntensity = 0;
  private cameraTarget = new THREE_LIB.Vector3(0, 0, 0);
  private currentCameraPos = new THREE_LIB.Vector3(0, 40, 0);

  constructor(container: HTMLElement) {
    this.scene = new THREE_LIB.Scene();
    this.scene.background = new THREE_LIB.Color(0x050508);

    const aspect = window.innerWidth / window.innerHeight;
    const d = 14;
    this.camera = new THREE_LIB.OrthographicCamera(-d * aspect, d * aspect, d, -d, 0.1, 1000);
    this.camera.position.set(0, 40, 0);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE_LIB.WebGLRenderer({ 
        antialias: true,
        powerPreference: 'high-performance',
    });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE_LIB.PCFSoftShadowMap;
    container.appendChild(this.renderer.domElement);

    const dirLight = new THREE_LIB.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(20, 40, 20);
    dirLight.castShadow = true;
    dirLight.shadow.camera.left = -30;
    dirLight.shadow.camera.right = 30;
    dirLight.shadow.camera.top = 30;
    dirLight.shadow.camera.bottom = -30;
    dirLight.shadow.mapSize.set(1024, 1024);
    this.scene.add(dirLight);

    const ambLight = new THREE_LIB.AmbientLight(0x404040, 0.8);
    this.scene.add(ambLight);

    window.addEventListener('resize', () => {
      const aspect = window.innerWidth / window.innerHeight;
      this.camera.left = -d * aspect;
      this.camera.right = d * aspect;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    }, { passive: true });
  }

  addShake(intensity: number) {
    // Sharp precision clamping
    this.shakeIntensity = Math.min(this.shakeIntensity + intensity, 1.0);
  }

  update(dt: number, targetPos?: THREE_LIB.Vector3) {
    if (targetPos) {
        this.cameraTarget.lerp(targetPos, 5.0 * dt);
    }

    this.currentCameraPos.x = THREE_LIB.MathUtils.lerp(this.currentCameraPos.x, this.cameraTarget.x, 4.0 * dt);
    this.currentCameraPos.z = THREE_LIB.MathUtils.lerp(this.currentCameraPos.z, this.cameraTarget.z, 4.0 * dt);
    
    let shakeX = 0, shakeZ = 0;
    if (this.shakeIntensity > 0) {
      const amount = this.shakeIntensity * this.shakeIntensity;
      shakeX = (Math.random() * 2 - 1) * amount;
      shakeZ = (Math.random() * 2 - 1) * amount;
      
      // EXTREMELY AGGRESSIVE DECAY: Stops vibration almost instantly for a "precise" feel
      this.shakeIntensity -= 12.0 * dt; 
      if (this.shakeIntensity < 0) this.shakeIntensity = 0;
    }

    this.camera.position.set(this.currentCameraPos.x + shakeX, 40, this.currentCameraPos.z + shakeZ);
    this.camera.lookAt(this.currentCameraPos.x, 0, this.currentCameraPos.z);
  }
}

export function createTextTexture(text: string, color: string): THREE_LIB.CanvasTexture {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    canvas.width = 256;
    canvas.height = 128;
    ctx.font = 'bold 80px Arial Black, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    
    ctx.shadowColor = 'rgba(0,0,0,0.8)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetX = 4;
    ctx.shadowOffsetY = 4;
    
    ctx.fillStyle = color;
    ctx.fillText(text, 128, 64);
    
    const texture = new THREE_LIB.CanvasTexture(canvas);
    texture.minFilter = THREE_LIB.LinearFilter;
    return texture;
}

export class GameLoop {
  private lastTime = 0;
  private acc = 0;
  private FIXED_STEP = 1 / 120; 
  private requestId: number | null = null;

  constructor(private onTick: (dt: number) => void) {}

  start() {
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  stop() {
    if (this.requestId !== null) cancelAnimationFrame(this.requestId);
  }

  private loop = (now: number) => {
    const delta = Math.min(0.1, (now - this.lastTime) / 1000);
    this.lastTime = now;
    this.acc += delta;

    while (this.acc >= this.FIXED_STEP) {
      this.onTick(this.FIXED_STEP);
      this.acc -= this.FIXED_STEP;
    }

    this.requestId = requestAnimationFrame(this.loop);
  };
}
