
import React from 'react';

const Section: React.FC<{ title: string; children: React.ReactNode }> = ({ title, children }) => (
  <div className="mb-10 animate-in fade-in slide-in-from-left duration-700">
    <h3 className="text-emerald-500 font-black text-xl mb-4 tracking-tighter uppercase italic border-b border-emerald-900/50 pb-2 flex justify-between items-center">
      {title}
      <span className="text-[10px] text-zinc-600 not-italic tracking-normal">REF: GDD_v1.2</span>
    </h3>
    <div className="text-zinc-400 leading-relaxed text-lg space-y-4">
      {children}
    </div>
  </div>
);

const TechBadge: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="px-2 py-0.5 bg-emerald-900/30 text-emerald-400 border border-emerald-800/50 rounded text-sm font-bold mx-1">
    {children}
  </span>
);

const LoreCard: React.FC<{ title: string; subtitle: string; children: React.ReactNode }> = ({ title, subtitle, children }) => (
  <div className="bg-zinc-900/30 border-l-4 border-amber-600 p-6 mb-4">
    <h4 className="text-amber-500 font-bold uppercase text-sm tracking-widest">{title}</h4>
    <div className="text-xs text-zinc-500 italic mb-2">{subtitle}</div>
    <p className="text-zinc-400 text-sm leading-snug">{children}</p>
  </div>
);

const EditorNotes01: React.FC = () => {
  return (
    <div className="min-h-screen bg-[#09090b] text-zinc-300 font-mono p-8 md:p-20 overflow-y-auto selection:bg-emerald-500 selection:text-black">
      <div className="max-w-4xl mx-auto">
        <header className="mb-20 animate-in fade-in zoom-in duration-1000">
          <div className="text-emerald-500 text-sm font-bold tracking-[0.5em] mb-4 uppercase opacity-60">Master GDD & Technical Manifesto</div>
          <h1 className="text-6xl md:text-8xl font-black text-white italic tracking-tighter leading-none mb-6">
            MANA <span className="text-emerald-600">WARRIORS</span>
          </h1>
          <div className="flex gap-4 items-center">
            <p className="text-2xl text-zinc-500 font-medium italic">The Legend of Maui & The Eternal Archipelago.</p>
            <span className="bg-amber-600 text-black px-2 py-1 text-[10px] font-black rounded uppercase">Phase 1: Divine Trials</span>
          </div>
        </header>

        <Section title="01. The GDD-Lite Outline">
          <div className="space-y-8 mt-6">
            <LoreCard title="The Protagonist: Maui" subtitle="The Castaway Prince">
              Born to the royal line of Hawaii, Maui was betrayed at age 4 and cast into the ocean during the Atlantean occupation. Rescued by the gods, he begins a 10-year odyssey on the Floating Island.
            </LoreCard>

            <LoreCard title="Act II: The Divine Trials" subtitle="Current Gameplay Focus">
              Maui must complete 18 trials overseen by the 13 major Hawaiian gods (Pele, Kū, Kanaloa, etc.). This "Arena Mode" allows players to master elemental Mana systems and build their strength through divine blessings.
            </LoreCard>

            <LoreCard title="Act III: The Liberation" subtitle="Upcoming Roadmap">
              Upon reaching age 16, Maui returns to his homeland. The game transitions from instanced trials to a regional liberation campaign, utilizing a "Conquest" map where players free villages and sabotage Atlantean chemical factories.
            </LoreCard>
          </div>
        </Section>

        <Section title="02. Core Systems Architecture">
          <p>
            Mana Warriors is built on a <TechBadge>120Hz Fixed-Step Loop</TechBadge>. The engine logic (physics, collisions, state machines) is decoupled from the React rendering layer to ensure zero input lag.
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-6">
            <div className="bg-zinc-900/50 p-4 border border-zinc-800">
              <h5 className="text-white font-bold text-xs uppercase mb-2">Combat Stance Engine</h5>
              <p className="text-[11px] text-zinc-500">
                Implements a frame-perfect windup/active/recovery sequence for melee swings, allowing for sophisticated "cleave" logic and hit-stop feedback.
              </p>
            </div>
            <div className="bg-zinc-900/50 p-4 border border-zinc-800">
              <h5 className="text-white font-bold text-xs uppercase mb-2">Elemental Mana Bridge</h5>
              <p className="text-[11px] text-zinc-500">
                A rogue-lite upgrade system using React state to handle global multipliers. These buffs are injected into the 3D entity models via a throttled synchronization hook.
              </p>
            </div>
          </div>
        </Section>

        <Section title="03. Gameplay Evolution">
          <ul className="list-none space-y-6">
            <li className="flex gap-4">
              <span className="text-emerald-500 font-bold">I.</span>
              <span><strong>Arena (Trials):</strong> Small-scale high-intensity combat to test build synergies. (Current Build)</span>
            </li>
            <li className="flex gap-4">
              <span className="text-emerald-500 font-bold">II.</span>
              <span><strong>Hub (Safe Zones):</strong> Village resistance centers for social interaction, Konane mini-games, and hula rituals (buffs).</span>
            </li>
            <li className="flex gap-4">
              <span className="text-emerald-500 font-bold">III.</span>
              <span><strong>Campaign (Liberation):</strong> Large-scale map nodes featuring Atlantean "Techno-Organic" bosses and factory-siege objectives.</span>
            </li>
          </ul>
        </Section>

        <footer className="mt-20 pt-10 border-t border-zinc-900 text-zinc-600 text-xs flex justify-between items-center italic">
          <div>PRODUCED FOR: MANA WARRIORS ARCHIVE</div>
          <div className="text-emerald-900 font-bold tracking-widest uppercase">END OF DOC</div>
        </footer>
      </div>
    </div>
  );
};

export default EditorNotes01;
