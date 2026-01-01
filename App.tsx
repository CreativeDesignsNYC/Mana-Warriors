
import React, { useEffect, useRef, useState, useCallback } from 'react';
import { RendererService, InputManager, GameLoop } from './engine/GameEngine';
import { ManaWarriors } from './game/ManaWarriors';
import { GAME_CONFIG } from './config/game.json.ts';
import { UpgradeDef } from './types';
import { sfx } from './engine/AudioService';

const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement>(null);
  const gameRef = useRef<ManaWarriors | null>(null);
  const [hasStarted, setHasStarted] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [narrativeVisible, setNarrativeVisible] = useState(false);
  const [gameState, setGameState] = useState<any>({
    hp: 0, hpMax: 0, mana: 0, manaMax: 100, specialCost: 40, score: 0, lives: 3, loop: 1, combo: 1, 
    roomName: "", roomNarrative: "", isPaused: false, showUpgrades: false, showRoomClear: false, isVictory: false, 
    damageFlash: false, boss: null, upgrades: {}, upgradeChoices: [], isFrenzy: false
  });

  const [delayedHp, setDelayedHp] = useState(0);
  const [delayedMana, setDelayedMana] = useState(0);

  // Tablet Joystick State
  const [joystick, setJoystick] = useState<{ active: boolean, startX: number, startY: number, curX: number, curY: number } | null>(null);

  const handleUIUpdate = useCallback((state: any) => {
    setGameState((prev: any) => ({ ...prev, ...state }));
  }, []);

  const dismissNarrative = useCallback(() => {
    if (narrativeVisible) {
      setNarrativeVisible(false);
      if (gameRef.current) {
        gameRef.current.pauseWorld = false;
      }
    }
  }, [narrativeVisible]);

  useEffect(() => {
    // Detect touch support
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    setShowControls(isTouch);

    // Global gesture prevention
    const preventGestures = (e: Event) => {
      e.preventDefault();
    };

    // Specifically for iOS Safari pinch-to-zoom
    document.addEventListener('gesturestart', preventGestures);
    document.addEventListener('gesturechange', preventGestures);
    document.addEventListener('gestureend', preventGestures);

    // Prevent double-tap zoom
    let lastTouchEnd = 0;
    const preventDoubleTap = (e: TouchEvent) => {
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
            e.preventDefault();
        }
        lastTouchEnd = now;
    };
    document.addEventListener('touchend', preventDoubleTap, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', preventGestures);
      document.removeEventListener('gesturechange', preventGestures);
      document.removeEventListener('gestureend', preventGestures);
      document.removeEventListener('touchend', preventDoubleTap);
    };
  }, []);

  // Handle narrative dismissal via click/key
  useEffect(() => {
    if (!narrativeVisible) return;

    const onInteraction = (e: MouseEvent | KeyboardEvent | TouchEvent) => {
      dismissNarrative();
    };

    window.addEventListener('mousedown', onInteraction);
    window.addEventListener('keydown', onInteraction);
    window.addEventListener('touchstart', onInteraction, { passive: false });

    return () => {
      window.removeEventListener('mousedown', onInteraction);
      window.removeEventListener('keydown', onInteraction);
      window.removeEventListener('touchstart', onInteraction);
    };
  }, [narrativeVisible, dismissNarrative]);

  // Handle narrative visibility lifecycle
  useEffect(() => {
    if (gameState.roomName) {
      setNarrativeVisible(true);
      // Automatically pause world when showing narrative
      if (gameRef.current) {
        gameRef.current.pauseWorld = true;
      }
    }
  }, [gameState.roomName]);

  useEffect(() => {
    if (gameState.hp !== delayedHp) {
      const timer = setTimeout(() => setDelayedHp(gameState.hp), 250);
      return () => clearTimeout(timer);
    }
  }, [gameState.hp, delayedHp]);

  useEffect(() => {
    if (gameState.mana !== delayedMana) {
      const timer = setTimeout(() => setDelayedMana(gameState.mana), 250);
      return () => clearTimeout(timer);
    }
  }, [gameState.mana, delayedMana]);

  useEffect(() => {
    if (!containerRef.current || !hasStarted) return;
    sfx.init();
    const renderer = new RendererService(containerRef.current);
    const input = new InputManager();
    const game = new ManaWarriors(renderer, input, handleUIUpdate);
    gameRef.current = game;
    const loop = new GameLoop((dt) => { game.update(dt); });
    const frame = () => {
      if (!gameRef.current) return;
      gameRef.current.renderer.renderer.render(gameRef.current.scene, gameRef.current.renderer.camera);
      requestAnimationFrame(frame);
    };
    loop.start(); requestAnimationFrame(frame);
    return () => loop.stop();
  }, [hasStarted, handleUIUpdate]);

  const selectUpgrade = (u: UpgradeDef) => {
    if (gameRef.current) { 
      gameRef.current.applyUpgrade(u); 
      setGameState((prev: any) => ({ ...prev, showUpgrades: false })); 
    }
  };

  useEffect(() => {
    const handleKeys = (e: KeyboardEvent) => {
      if (gameState.showUpgrades && gameState.upgradeChoices.length > 0) {
        if (e.code === "Digit1" && gameState.upgradeChoices[0]) selectUpgrade(gameState.upgradeChoices[0]);
        if (e.code === "Digit2" && gameState.upgradeChoices[1]) selectUpgrade(gameState.upgradeChoices[1]);
        if (e.code === "Digit3" && gameState.upgradeChoices[2]) selectUpgrade(gameState.upgradeChoices[2]);
      }
    };
    window.addEventListener('keydown', handleKeys);
    return () => window.removeEventListener('keydown', handleKeys);
  }, [gameState.showUpgrades, gameState.upgradeChoices]);

  // JOYSTICK LOGIC
  const handleJoystickStart = (e: React.TouchEvent) => {
    if (narrativeVisible) return;
    e.preventDefault(); 
    const touch = e.touches[0];
    setJoystick({ active: true, startX: touch.clientX, startY: touch.clientY, curX: touch.clientX, curY: touch.clientY });
  };

  const handleJoystickMove = (e: React.TouchEvent) => {
    if (narrativeVisible) return;
    e.preventDefault(); 
    if (!joystick || !gameRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - joystick.startX;
    const dy = touch.clientY - joystick.startY;
    const dist = Math.sqrt(dx * dx + dy * dy);
    const maxDist = 60;
    
    const limitedDx = dist > maxDist ? (dx / dist) * maxDist : dx;
    const limitedDy = dist > maxDist ? (dy / dist) * maxDist : dy;

    setJoystick({ ...joystick, curX: joystick.startX + limitedDx, curY: joystick.startY + limitedDy });
    
    // Set move vector in Game Engine
    const input = gameRef.current.input;
    input.moveVector.set(limitedDx / maxDist, 0, limitedDy / maxDist);
  };

  const handleJoystickEnd = (e: React.TouchEvent) => {
    if (narrativeVisible) return;
    e.preventDefault();
    setJoystick(null);
    if (gameRef.current) gameRef.current.input.moveVector.set(0, 0, 0);
  };

  const handleVirtualButton = (code: string, isDown: boolean, e: React.TouchEvent) => {
    if (narrativeVisible) return;
    e.preventDefault(); 
    if (gameRef.current) gameRef.current.input.setKey(code, isDown);
  };

  if (!hasStarted) {
    return (
      <div className="flex items-center justify-center w-full h-full bg-black text-white font-mono overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-b from-emerald-900/20 to-black pointer-events-none" />
        <div className="text-center p-12 border-4 border-emerald-600 rounded-[3rem] animate-in zoom-in duration-700 bg-zinc-900/50 relative z-10 backdrop-blur-sm shadow-[0_0_50px_rgba(16,185,129,0.3)]">
          <div className="absolute -top-10 left-1/2 -translate-x-1/2 bg-amber-600 text-black px-4 py-1 font-black text-xs rounded-full uppercase tracking-widest shadow-lg">Phase 1: Divine Trials</div>
          <h1 className="text-8xl font-black mb-4 italic tracking-tighter text-emerald-500 drop-shadow-[0_0_30px_rgba(16,185,129,0.5)] leading-none">MANA WARRIORS</h1>
          <p className="text-zinc-500 text-xl mb-12 uppercase tracking-[0.5em]">The Eternal Archipelago Awaits</p>
          
          <div className="mb-12 flex flex-col items-center gap-6">
            <button 
              onClick={() => setHasStarted(true)} 
              className="group relative px-20 py-8 bg-emerald-600 text-white font-black text-4xl rounded-full hover:bg-white hover:text-emerald-600 transition-all shadow-[0_12px_0_0_#065f46] active:shadow-none active:translate-y-3 uppercase"
            >
              <span className="block group-hover:scale-110 transition-transform">Enter Trials</span>
              <span className="absolute -bottom-14 left-1/2 -translate-x-1/2 text-[10px] text-zinc-600 tracking-[0.3em] font-bold opacity-0 group-hover:opacity-100 transition-opacity">10-YEAR TRAINING ARC</span>
            </button>
            
            <button 
              disabled 
              className="px-14 py-4 bg-zinc-800/50 text-zinc-600 font-black text-xl rounded-full border border-zinc-700/50 cursor-not-allowed uppercase opacity-50 grayscale"
            >
              Liberation Campaign <span className="text-[10px] ml-2 opacity-50 font-bold tracking-normal">(LOCKED)</span>
            </button>
          </div>

          <div className="mt-14 grid grid-cols-2 gap-6 text-zinc-400 text-left max-w-lg mx-auto border-t border-zinc-700 pt-8 text-lg">
             <div><span className="text-white font-bold tracking-tighter">WASD</span> Move</div>
             <div><span className="text-white font-bold tracking-tighter">SPACE</span> Strike</div>
             <div><span className="text-white font-bold tracking-tighter">SHIFT</span> Dash</div>
             <div><span className="text-white font-bold tracking-tighter">E / K</span> Burst</div>
          </div>
        </div>
        
        <div className="absolute bottom-10 left-10 text-zinc-800 text-[10px] font-bold tracking-widest uppercase opacity-40">
          Atlantean Occupation Level: EXTREME // Territory: 95% Occupied
        </div>
      </div>
    );
  }

  const isManaReady = gameState.mana >= gameState.specialCost;
  const isLowHp = gameState.hp < gameState.hpMax * 0.3;
  const saturation = gameState.isFrenzy ? 'saturate-[1.5]' : (gameState.combo > 3 ? 'saturate-[0.7]' : 'saturate-100');

  return (
    <div className={`relative w-full h-full overflow-hidden bg-black select-none font-mono cursor-default transition-all duration-700 ${saturation}`}>
      <div ref={containerRef} className="w-full h-full" />
      
      <div className={`absolute inset-0 pointer-events-none z-40 transition-all duration-500 ${isLowHp ? 'shadow-[inset_0_0_150px_rgba(153,27,27,0.4)]' : (gameState.isFrenzy ? 'shadow-[inset_0_0_150px_rgba(249,115,22,0.2)]' : 'shadow-[inset_0_0_100px_rgba(0,0,0,0.6)]')}`} />
      
      {gameState.damageFlash && <div className="absolute inset-0 bg-red-600/30 pointer-events-none z-50 animate-pulse" />}

      {/* Narrative Entry Display */}
      {narrativeVisible && !gameState.showUpgrades && !gameState.showRoomClear && (
        <div 
          onClick={dismissNarrative}
          className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-sm z-[100] cursor-pointer animate-in fade-in duration-500"
        >
          <div key={gameState.roomName} className="w-[45rem] text-center animate-in slide-in-from-bottom duration-[800ms] pointer-events-none">
              <div className="text-amber-500 text-xs font-black tracking-[0.5em] mb-4 uppercase drop-shadow-md">Divine Challenge Node</div>
              <h2 className="text-white text-6xl font-black italic tracking-tighter drop-shadow-[0_10px_20px_rgba(0,0,0,0.5)] mb-6 uppercase leading-none">{gameState.roomName}</h2>
              <p className="text-emerald-300 text-2xl font-bold bg-black/80 px-10 py-6 border-l-8 border-emerald-500 shadow-2xl backdrop-blur-md mb-8">{gameState.roomNarrative}</p>
              <div className="text-white/60 font-black tracking-[0.4em] uppercase animate-pulse text-sm">Initiate Trial</div>
          </div>
        </div>
      )}

      {/* Boss Health Bar */}
      {gameState.boss && !gameState.showRoomClear && (
        <div className="absolute top-12 left-1/2 -translate-x-1/2 w-[60%] z-20 animate-in slide-in-from-top duration-700 text-center">
            <div className="text-center font-black text-white italic tracking-[0.3em] mb-2 text-2xl drop-shadow-lg uppercase">{gameState.boss.name}</div>
            <div className="h-6 bg-zinc-900 border-2 border-zinc-700 p-1 rounded-sm overflow-hidden shadow-[0_0_30px_rgba(0,0,0,1)]">
                <div className="h-full bg-gradient-to-r from-red-600 via-purple-600 to-orange-500 transition-all duration-300 relative" style={{ width: `${(gameState.boss.hp/gameState.boss.hpMax)*100}%` }}>
                    <div className="absolute inset-0 bg-white/10 animate-pulse" />
                </div>
            </div>
            <div className="text-[10px] text-zinc-500 mt-2 font-bold tracking-widest uppercase">Target Threat Level: DESTRUCTION</div>
        </div>
      )}

      {/* HUD Left */}
      <div className="absolute top-6 left-6 flex flex-col gap-4 pointer-events-none z-10">
        <div className="flex items-center gap-3">
            <div className="text-2xl font-black bg-black/70 px-6 py-2 rounded-sm border-l-8 border-emerald-500 text-white uppercase italic tracking-tighter shadow-xl backdrop-blur-md flex items-center gap-3">
              <span className="opacity-50 text-sm">DIVINE</span> TRIALS
            </div>
            <button 
              onClick={() => setShowControls(!showControls)}
              className="pointer-events-auto bg-black/70 p-2 border border-emerald-900/50 rounded-md text-emerald-500 hover:text-white transition-colors shadow-lg"
              title="Toggle Touch Controls"
            >
              {showControls ? '⌨️' : '🎮'}
            </button>
        </div>
        
        <div className="bg-black/70 p-5 rounded-sm flex flex-col gap-4 border border-zinc-800 backdrop-blur-md shadow-2xl">
            <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between px-1">
                    <div className={`text-xs font-black uppercase tracking-widest ${isLowHp ? 'text-red-500' : 'text-zinc-500'}`}>Spirit Vitality</div>
                    <div className="flex gap-1">
                        {[...Array(3)].map((_, i) => (
                           <div key={i} className={`text-xl ${i < gameState.lives ? 'text-red-500 drop-shadow-[0_0_10px_rgba(239,68,68,0.5)]' : 'text-zinc-800 opacity-40'}`}>❤</div>
                        ))}
                    </div>
                </div>
                <div className="flex-1 w-64 h-6 bg-zinc-900 rounded-sm border border-zinc-700 p-1 relative overflow-hidden">
                    <div className="h-full bg-zinc-800 transition-all duration-500 absolute" style={{ width: `${(delayedHp/gameState.hpMax)*100}%` }} />
                    <div className={`h-full transition-all duration-300 relative ${isLowHp ? 'bg-red-500 animate-pulse' : 'bg-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.4)]'}`} style={{ width: `${(gameState.hp/gameState.hpMax)*100}%` }} />
                </div>
            </div>
            
            <div className="flex flex-col gap-2">
                <div className="text-xs font-black uppercase tracking-widest text-zinc-500 px-1">Mana Core Charge</div>
                <div className="flex-1 h-6 bg-zinc-900 rounded-sm border border-zinc-700 p-1 relative overflow-hidden">
                    <div className="h-full bg-zinc-800 transition-all duration-500 absolute" style={{ width: `${(delayedMana/gameState.manaMax)*100}%` }} />
                    <div className={`h-full transition-all duration-300 relative ${isManaReady ? 'bg-emerald-400 shadow-[0_0_20px_rgba(52,211,153,0.6)] animate-pulse' : 'bg-emerald-900'}`} style={{ width: `${(gameState.mana/gameState.manaMax)*100}%` }} />
                    <div className="absolute h-full w-0.5 bg-white/40 top-0 z-20" style={{ left: `${(gameState.specialCost/gameState.manaMax)*100}%` }} />
                </div>
            </div>
        </div>
      </div>

      {/* Touch Joystick Overlay */}
      {showControls && !gameState.isPaused && (
        <div 
          className="absolute inset-0 z-30" 
          onTouchStart={handleJoystickStart}
          onTouchMove={handleJoystickMove}
          onTouchEnd={handleJoystickEnd}
        >
          {/* Movement Joystick Visual */}
          {joystick && (
            <div 
              className="absolute pointer-events-none rounded-full border-4 border-white/20 bg-white/5 backdrop-blur-sm shadow-xl flex items-center justify-center animate-in fade-in duration-200"
              style={{ left: joystick.startX - 60, top: joystick.startY - 60, width: 120, height: 120 }}
            >
              <div 
                className="absolute w-14 h-14 rounded-full bg-emerald-500/80 shadow-[0_0_20px_rgba(16,185,129,1)] border-2 border-white/40"
                style={{ transform: `translate(${(joystick.curX - joystick.startX)}px, ${(joystick.curY - joystick.startY)}px)` }}
              />
            </div>
          )}

          {/* Action Buttons Ergo Grid */}
          <div className="absolute bottom-10 right-10 flex flex-col gap-6 pointer-events-auto">
             <div className="flex gap-6 justify-end">
                {/* Dash Button */}
                <button 
                  className="w-24 h-24 rounded-full bg-white/10 border-4 border-emerald-500/50 backdrop-blur-md flex items-center justify-center text-white text-3xl font-black shadow-2xl active:scale-90 active:bg-emerald-500/30 transition-all uppercase tracking-tighter italic"
                  onTouchStart={(e) => { handleVirtualButton("ShiftLeft", true, e); }}
                  onTouchEnd={(e) => { handleVirtualButton("ShiftLeft", false, e); }}
                >
                  DASH
                </button>
                {/* Burst Button */}
                <button 
                  className={`w-28 h-28 rounded-full border-4 backdrop-blur-md flex flex-col items-center justify-center text-white text-3xl font-black shadow-2xl active:scale-90 transition-all ${isManaReady ? 'bg-emerald-600/40 border-emerald-400 animate-pulse' : 'bg-zinc-800/40 border-zinc-700 grayscale'}`}
                  onTouchStart={(e) => { handleVirtualButton("KeyE", true, e); }}
                  onTouchEnd={(e) => { handleVirtualButton("KeyE", false, e); }}
                >
                  <span className="text-sm tracking-widest opacity-60">BURST</span>
                  ⚡
                </button>
             </div>
             {/* Attack Button Large */}
             <div className="flex justify-end pr-8">
                <button 
                  className="w-36 h-36 rounded-full bg-emerald-500/20 border-8 border-white/20 backdrop-blur-lg flex items-center justify-center text-white text-5xl font-black shadow-[0_0_50px_rgba(16,185,129,0.2)] active:scale-95 active:bg-emerald-500/40 transition-all"
                  onTouchStart={(e) => { handleVirtualButton("Space", true, e); }}
                  onTouchEnd={(e) => { handleVirtualButton("Space", false, e); }}
                >
                  🗡️
                </button>
             </div>
          </div>
        </div>
      )}

      {/* Combo Indicator Center */}
      {gameState.combo > 1 && (
        <div key={gameState.combo} className="absolute bottom-24 left-1/2 -translate-x-1/2 text-center pointer-events-none z-20 animate-in bounce-in duration-300">
           <div className={`text-8xl font-black italic tracking-tighter drop-shadow-[0_0_20px_rgba(16,185,129,0.5)] ${gameState.combo >= 5 ? 'text-orange-500 scale-125 rotate-6' : (gameState.combo > 3 ? 'text-yellow-400 scale-110' : 'text-white')} transition-all`}>
              {gameState.combo}X
           </div>
           <div className="text-zinc-500 font-bold uppercase tracking-[0.3em] bg-black/40 px-4">Divine Combo Chain</div>
        </div>
      )}

      {/* Room Clear Overlay */}
      {gameState.showRoomClear && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-[70] bg-emerald-900/20 backdrop-blur-[6px]">
           <div className="bg-emerald-500 text-black px-20 py-12 font-black text-8xl italic transform -skew-x-12 animate-in zoom-in duration-300 shadow-[20px_20px_0_0_rgba(0,0,0,1)] border-[12px] border-black uppercase">Trial Complete</div>
        </div>
      )}

      {/* Upgrade Modal */}
      {gameState.showUpgrades && !gameState.isVictory && !gameState.showRoomClear && (
        <div className="absolute inset-0 bg-black/95 backdrop-blur-2xl flex items-center justify-center p-12 z-[60] animate-in fade-in duration-500">
          <div className="bg-zinc-950 border-4 border-emerald-800 rounded-[3rem] p-16 max-w-7xl w-full shadow-[0_0_150px_rgba(16,185,129,0.1)] overflow-y-auto max-h-screen">
            <h2 className="text-7xl font-black text-white mb-2 text-center tracking-tighter uppercase italic text-emerald-500 drop-shadow-lg leading-none">DIVINE BLESSING</h2>
            <p className="text-center text-zinc-500 mb-20 uppercase tracking-[0.8em] font-bold">The Gods Offer Their Favor</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-12">
              {gameState.upgradeChoices.map((u: UpgradeDef, idx: number) => (
                <button key={u.id} onClick={() => selectUpgrade(u)} className="bg-zinc-900 hover:bg-zinc-800 border-b-[16px] border-black hover:border-emerald-600 p-12 rounded-[2rem] text-left transition-all group relative active:translate-y-2 active:border-b-0 shadow-2xl">
                  <div className="absolute -top-6 -left-6 w-20 h-20 bg-amber-600 rounded-2xl rotate-12 flex items-center justify-center font-black text-3xl text-white shadow-xl group-hover:scale-110 group-hover:rotate-0 transition-transform tracking-tighter">MANA</div>
                  <div className="text-emerald-500 text-xs font-black mb-6 tracking-[0.5em] uppercase opacity-60 italic">Blessing Slot [0{idx+1}]</div>
                  <div className="text-4xl font-black text-white mb-8 uppercase tracking-tighter group-hover:text-emerald-400 leading-none italic">{u.name}</div>
                  <div className="text-zinc-400 text-lg leading-relaxed font-medium">{u.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Victory / Ending Screen */}
      {gameState.isVictory && gameState.hp > 0 && (
        <div className="absolute inset-0 bg-black/98 flex items-center justify-center z-[100] animate-in fade-in duration-1000">
          <div className="text-center bg-zinc-950 border-[15px] border-emerald-500 p-20 rounded-[5rem] shadow-[0_0_200px_rgba(16,185,129,0.4)] max-w-5xl">
            <h1 className="text-[8rem] font-black text-emerald-500 mb-4 tracking-tighter italic drop-shadow-2xl leading-none">TRIAL HERO</h1>
            <p className="text-white text-3xl mb-16 uppercase tracking-[0.6em] opacity-80 font-black">Divine Training Arc Complete</p>
            <div className="text-6xl font-black text-white mb-20 italic">MAUI REACHES AGE 16</div>
            <div className="flex gap-10 justify-center">
                <button onClick={() => gameRef.current?.continueGame()} className="px-14 py-8 bg-emerald-600 text-white font-black text-4xl rounded-full hover:bg-white hover:text-emerald-600 transition-all shadow-[0_12px_0_0_#064e3b] active:shadow-none active:translate-y-3 uppercase tracking-tighter italic">Enter New Era (NG+)</button>
                <button onClick={() => window.location.reload()} className="px-14 py-8 bg-zinc-800 text-white font-black text-3xl rounded-full hover:bg-white hover:text-black transition-all shadow-[0_12px_0_0_#000000] active:shadow-none active:translate-y-3 uppercase tracking-tighter">Exit Archipelago</button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Screen */}
      {gameState.hp <= 0 && gameState.lives <= 0 && (
        <div className="absolute inset-0 bg-red-950/95 backdrop-blur-3xl flex items-center justify-center z-[100] animate-in fade-in duration-1000">
          <div className="text-center">
            <h1 className="text-[12rem] font-black text-white mb-6 drop-shadow-[0_20px_40px_rgba(0,0,0,1)] italic tracking-tighter leading-none">TRIAL FAILED</h1>
            <p className="text-3xl text-red-200 mb-20 uppercase tracking-[0.6em] opacity-80 font-bold">The Gods Rescind Their Favor</p>
            <button onClick={() => window.location.reload()} className="px-20 py-10 bg-white text-red-900 font-black text-4xl rounded-full hover:bg-red-200 transition-all shadow-[15px_15px_0_0_rgba(0,0,0,1)] active:shadow-none active:translate-x-3 active:translate-y-3 uppercase tracking-tighter italic">Return to Training</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default App;
