
import { GameConfig } from '../types';

export const GAME_CONFIG: GameConfig = {
  "player": {
    "hpMax": 100,
    "moveSpeed": 9.5,
    "attack": { "damage": 1.5, "range": 2.8, "windup": 0.04, "active": 0.08, "recovery": 0.06, "knockback": 5.5 },
    "dash": { "distance": 7.5, "duration": 0.09, "iframes": 0.15, "cooldown": 0.35 },
    "postHitInvuln": 0.4,
    "manaMax": 100,
    "specialCost": 40
  },
  "scoring": { "E1": 10, "E2": 25, "E3": 30, "combo": { "killsPerStep": 10, "maxMultiplier": 5 } },
  "enemies": {
    "E1_Skitter": { "hp": 1.5, "speed": 4.5, "contactDamage": 15, "contactCooldown": 0.6, "radius": 0.35, "separation": { "radius": 0.75, "strength": 2.0 } },
    "E2_Spearman": { "hp": 5, "speed": 3.8, "damage": 25, "radius": 0.55, "preferredRange": { "min": 1.8, "max": 2.4 }, "attack": { "windup": 0.3, "lungeDuration": 0.12, "recovery": 0.3, "knockback": 3.5 } },
    "E3_Spitter": { "hp": 4, "speed": 2.5, "damage": 20, "radius": 0.5, "preferredRange": { "min": 4.5, "max": 6.5 }, "fireCooldown": 1.2, "projectile": { "speed": 7.5, "lifetime": 2.0 } },
    "E4_VoidBeast": { "hp": 10, "speed": 2.2, "radius": 0.8, "damage": 40, "pulseInterval": 2.5, "pulseRadius": 4.5 },
    "E5_Guardian": { "hp": 15, "speed": 1.8, "radius": 0.9, "shieldAngle": 1.5, "damage": 20 },
    "E6_Warlock": { "hp": 12, "speed": 2.2, "radius": 0.65, "summonInterval": 5.0, "damage": 15 },
    "E7_Reaper": { "hp": 8, "speed": 5.5, "radius": 0.5, "attackCooldown": 1.0, "damage": 30 },
    "E8_Lightwisp": { "hp": 6, "speed": 6.5, "radius": 0.4, "explosionDamage": 50, "damage": 20 },
    "E9_StarSentry": { "hp": 20, "speed": 3.2, "radius": 0.7, "fireInterval": 2.5, "damage": 25 },
    "M1_Sentinel": { "hp": 60, "speed": 2.0, "radius": 1.2, "fireCooldown": 1.8, "bulletCount": 16, "bulletSpeed": 6.0, "isBoss": true, "damage": 30 },
    "M2_Colossus": { "hp": 100, "speed": 1.8, "radius": 1.8, "slamInterval": 3.5, "isBoss": true, "damage": 45 },
    "Boss1_Archon": { "hp": 200, "speed": 2.5, "radius": 2.0, "attackCooldown": 2.0, "isBoss": true, "damage": 50 },
    "Boss2_VoidQueen": { "hp": 350, "speed": 3.2, "radius": 2.2, "attackCooldown": 1.5, "isBoss": true, "damage": 60 },
    "Boss3_EternalKing": { "hp": 600, "speed": 4.5, "radius": 2.5, "isBoss": true, "damage": 80 }
  },
  "upgrades": [
    { "id": "sharp_edge", "name": "Sharp Edge", "desc": "+25% attack damage", "effects": { "attackDamageMul": 1.25 } },
    { "id": "quick_feet", "name": "Quick Feet", "desc": "+15% move speed", "effects": { "moveSpeedMul": 1.15 } },
    { "id": "wind_step", "name": "Wind Step", "desc": "-25% dash cooldown", "effects": { "dashCooldownMul": 0.75 } },
    { "id": "thick_skin", "name": "Thick Skin", "desc": "+25 Max Vitality", "effects": { "hpMaxAdd": 25 } },
    { "id": "spirit_mend", "name": "Spirit Mend", "desc": "Heal small amount on kill", "effects": { "healPerKill": 2 } },
    { "id": "mana_surge", "name": "Mana Surge", "desc": "+50% mana gain rate", "effects": { "manaGainMul": 1.5 } },
    { "id": "echo_strike", "name": "Echo Strike", "desc": "Attacks hit twice (50% effectiveness)", "effects": { "echoStrike": 1 } },
    { "id": "storm_call", "name": "Storm Call", "desc": "Lightning strikes random enemies every 3s", "effects": { "stormCall": 1 } },
    { "id": "dash_strike", "name": "Dash Strike", "desc": "Dashing through enemies deals damage", "effects": { "dashStrike": 2.0 } },
    { "id": "mana_bloom", "name": "Mana Bloom", "desc": "Special burst heals you for 20 Vitality", "effects": { "manaBloom": 1 } },
    { "id": "phantom_blade", "name": "Phantom Blade", "desc": "Attack windup reduced further", "effects": { "phantomBlade": 0.8 } },
    { "id": "celestial_wisps", "name": "Celestial Wisps", "desc": "Ancient spirits orbit you, dealing contact damage", "effects": { "orbitalWisps": 1 } },
    { "id": "phantom_step", "name": "Phantom Step", "desc": "Leave behind a damaging decoy whenever you dash", "effects": { "phantomStep": 1 } }
  ],
  "rooms": {
    "R1_Beach": {
      "name": "Azure Cove",
      "narrative": "You wash ashore the Forgotten Coast. The sand is warm, but the air hums with aggressive mana.",
      "biome": "beach", "shape": "circle", "radius": 14, "obstacles": [ { "kind": "crystal", "x": 5, "y": 0, "r": 0.6 } ],
      "waves": [
        { "spawns": [ { "type": "E1_Skitter", "count": 10 } ] },
        { "spawns": [ { "type": "E1_Skitter", "count": 8 }, { "type": "E2_Spearman", "count": 2 } ] }
      ], "reward": { "upgradePick": { "choices": 3 } }
    },
    "R2_Village": {
      "name": "Mana-Stone Village",
      "narrative": "A ghost village built into the cliffs. The inhabitants are gone, but their sentries remain.",
      "biome": "village", "shape": "circle", "radius": 15, "obstacles": [ { "kind": "hut", "x": 8, "y": 8, "r": 1.5 }, { "kind": "hut", "x": -8, "y": -8, "r": 1.5 } ],
      "waves": [
        { "spawns": [ { "type": "E1_Skitter", "count": 12 }, { "type": "E2_Spearman", "count": 4 } ] },
        { "spawns": [ { "type": "E3_Spitter", "count": 4 } ], "hasChest": true }
      ], "reward": { "upgradePick": { "choices": 3 } }
    },
    "R3_Jungle": {
      "name": "Emerald Canopy",
      "narrative": "The jungle is thick and hostile. Ancient spirits watch from the shadows of the giant ferns.",
      "biome": "jungle", "shape": "circle", "radius": 16, "obstacles": [ { "kind": "pillar", "x": 0, "y": 0, "r": 2.0 } ],
      "waves": [
        { "spawns": [ { "type": "E1_Skitter", "count": 15 }, { "type": "E7_Reaper", "count": 2 } ] },
        { "spawns": [ { "type": "E2_Spearman", "count": 6 } ] }
      ], "reward": { "upgradePick": { "choices": 3 } }
    },
    "M1_Boss": {
      "name": "Great Altar",
      "narrative": "An enormous mechanical guardian blocks the path to the inner islands.",
      "biome": "jungle", "shape": "circle", "radius": 14, "obstacles": [],
      "waves": [ { "spawns": [ { "type": "M1_Sentinel", "count": 1 } ] } ],
      "reward": { "upgradePick": { "choices": 3 } }
    },
    "R4_Cavern": {
      "name": "Basalt Depths",
      "narrative": "You descend into the volcanic tunnels. The air is thin and smells of sulfur.",
      "biome": "cavern", "shape": "circle", "radius": 15, "obstacles": [ { "kind": "crystal", "x": 6, "y": 6, "r": 1.2 }, { "kind": "crystal", "x": -6, "y": -6, "r": 1.2 } ],
      "waves": [
        { "spawns": [ { "type": "E4_VoidBeast", "count": 3 }, { "type": "E6_Warlock", "count": 2 } ] },
        { "spawns": [ { "type": "E7_Reaper", "count": 6 } ], "hasChest": true }
      ], "reward": { "upgradePick": { "choices": 3 } }
    },
    "R5_Volcano": {
      "name": "Magma Core",
      "narrative": "The center of the island. Lava flows freely, and the heat is unbearable.",
      "biome": "volcanic", "shape": "circle", "radius": 18, "obstacles": [ { "kind": "trap", "x": 0, "y": 0, "r": 3.0 } ],
      "waves": [
        { "spawns": [ { "type": "E5_Guardian", "count": 3 }, { "type": "E8_Lightwisp", "count": 4 } ] },
        { "spawns": [ { "type": "M2_Colossus", "count": 1 } ] }
      ], "reward": { "upgradePick": { "choices": 3 } }
    }
  },
  "stageChain": [
    { "type": "room", "id": "R1_Beach" },
    { "type": "room", "id": "R2_Village" },
    { "type": "room", "id": "R3_Jungle" },
    { "type": "room", "id": "M1_Boss" },
    { "type": "room", "id": "R4_Cavern" },
    { "type": "room", "id": "R5_Volcano" }
  ]
};
