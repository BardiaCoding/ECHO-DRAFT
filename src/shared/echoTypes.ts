// src/shared/echoTypes.ts
export interface InputSample {
  t: number;
  x: number;
  y: number;
}

export interface RecordedEcho {
  id: number;
  samples: InputSample[];
}

export type ModifierId =
  | 'chrono_dash'
  | 'twin_resonance'
  | 'overclock'
  | 'phase_swap'
  | 'echo_shockwave'
  | 'lightfoot'
  | 'time_dilator'
  | 'echo_amplifier'
  | 'ghost_step';

export interface ModifierDef {
  id: ModifierId;
  name: string;
  tag: string;
  description: string;
}

export interface SwitchDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  holdDurationSec: number; // 0 = must be actively stood on; >0 = stays active after release
  echoOnly?: boolean; // if true, the live player cannot activate it; only an echo can
}

export interface WallDef {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TeleporterDef {
  id: string;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  radius: number;
}

export interface OrbDef {
  id: string;
  x: number;
  y: number;
  radius: number;
}

export interface WaterDef {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface BotDef {
  id: string;
  x: number;
  y: number;
  radius: number;
  dirX: number; // unit direction (seeded per day, identical every loop)
  dirY: number;
}

export type WinCondition = 'switches' | 'echoGate';

export type Biome = 'foundry' | 'floodway' | 'archive' | 'orbital' | 'overgrown';

export interface BiomeTheme {
  id: Biome;
  name: string;
  bg: number; // base background fill
  paper: number; // room interior tint
  grid: number; // grid lines
  ink: number; // text / linework
  accent: number; // primary accent
  accentSoft: number; // soft accent
}

export const BIOME_THEMES: Record<Biome, BiomeTheme> = {
  foundry: {
    id: 'foundry',
    name: 'FOUNDRY',
    bg: 0xf4efe6,
    paper: 0xf4efe6,
    grid: 0xe3dac9,
    ink: 0x1e242b,
    accent: 0xc87d20,
    accentSoft: 0xf0c987,
  },
  floodway: {
    id: 'floodway',
    name: 'FLOODWAY',
    bg: 0xf4efe6,
    paper: 0xf4efe6,
    grid: 0xe3dac9,
    ink: 0x1e242b,
    accent: 0x2f6fb0,
    accentSoft: 0x9ecdf1,
  },
  archive: {
    id: 'archive',
    name: 'ARCHIVE',
    bg: 0xf4efe6,
    paper: 0xf4efe6,
    grid: 0xe3dac9,
    ink: 0x1e242b,
    accent: 0xb08d4c,
    accentSoft: 0xe0c890,
  },
  orbital: {
    id: 'orbital',
    name: 'ORBITAL',
    bg: 0xf4efe6,
    paper: 0xf4efe6,
    grid: 0xe3dac9,
    ink: 0x1e242b,
    accent: 0x38b2c8,
    accentSoft: 0x90e0f0,
  },
  overgrown: {
    id: 'overgrown',
    name: 'OVERGROWN',
    bg: 0xf4efe6,
    paper: 0xf4efe6,
    grid: 0xe3dac9,
    ink: 0x1e242b,
    accent: 0x6ba84a,
    accentSoft: 0xa8d080,
  },
};

export interface LaserDef {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  cycleSec: number;
  activeRatio: number; // e.g., 0.5 means on for half the cycle
  phaseOffsetSec?: number;
}

export interface RoomConfig {
  id: number;
  title: string;
  parLoops: number;
  width: number;
  height: number;
  spawn: { x: number; y: number };
  exitPos: { x: number; y: number; width: number; height: number };
  loopDurationSec: number;
  switches: SwitchDef[];
  switchSequence?: string[]; // if set, switches must be activated in this exact order
  walls: WallDef[];
  water: WaterDef[]; // impassable liquid — you and echoes cannot enter
  lasers: LaserDef[];
  teleporters: TeleporterDef[];
  orbs: OrbDef[]; // all orbs must be collected (by you or an echo) to unlock the exit
  bots: BotDef[]; // asteroid-style drifting hazards (seeded, identical every loop)
  botSpeed?: number;
  winCondition?: WinCondition; // defaults to 'switches'
  echoGatePos?: { x: number; y: number; width: number; height: number }; // required when winCondition === 'echoGate'
  biome?: Biome; // visual theme of the chamber
}

export const MODIFIER_POOL: ModifierDef[] = [
  {
    id: 'chrono_dash',
    name: 'CHRONO-DASH',
    tag: 'ACTIVE [SPACE]',
    description: 'Dash forward and phase cleanly through active lasers (2.5s cooldown).',
  },
  {
    id: 'twin_resonance',
    name: 'TWIN RESONANCE',
    tag: 'ECHO SYNERGY',
    description: 'All switches stay charged +1.5s longer after an echo leaves them.',
  },
  {
    id: 'overclock',
    name: 'OVERCLOCK',
    tag: 'TEMPO',
    description: '+28% movement speed, but loop timer tightens by 2.0s.',
  },
  {
    id: 'phase_swap',
    name: 'PHASE SWAP',
    tag: 'ACTIVE [E]',
    description: 'Swap positions with your newest active echo once per loop.',
  },
  {
    id: 'echo_shockwave',
    name: 'SPAWN PULSE',
    tag: 'PASSIVE',
    description: 'Starting a loop triggers any switch within 140px of spawn for 2.2s.',
  },
  {
    id: 'lightfoot',
    name: 'HEAVY FOOTFALL',
    tag: 'PASSIVE',
    description: 'Standing on a switch charges it for 1.2s even if it is a standard pad.',
  },
  {
    id: 'time_dilator',
    name: 'TIME DILATOR',
    tag: 'TEMPO',
    description: 'Stretches the loop timer by +2.0s, giving you and your echoes more room to plan.',
  },
  {
    id: 'echo_amplifier',
    name: 'ECHO AMPLIFIER',
    tag: 'ECHO SYNERGY',
    description: 'Echoes trip switches from a much wider radius (+26px reach).',
  },
  {
    id: 'ghost_step',
    name: 'GHOST STEP',
    tag: 'ACTIVE [G]',
    description: 'Phase cleanly through walls for a moment, once per loop.',
  },
];

export const DEFAULT_ROOMS: RoomConfig[] = [
  // 01 — BASICS: one pad, one loop of setup, no hazards.
  {
    id: 1,
    title: 'CHAMBER 01 // RELAY',
    biome: 'archive',
    parLoops: 2,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 280 },
    exitPos: { x: 685, y: 245, width: 54, height: 70 },
    loopDurationSec: 10,
    switches: [{ id: 's1', x: 400, y: 175, radius: 28, holdDurationSec: 0 }],
    walls: [{ x: 520, y: 120, width: 24, height: 190 }],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 02 — WATER: impassable liquid splits the chamber; route through the gap.
  {
    id: 2,
    title: 'CHAMBER 02 // FLOODWAY',
    biome: 'floodway',
    parLoops: 2,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 11,
    switches: [{ id: 's1', x: 400, y: 145, radius: 28, holdDurationSec: 0 }],
    walls: [],
    water: [
      { id: 'w1', x: 14, y: 250, width: 300, height: 60 },
      { id: 'w2', x: 400, y: 250, width: 380, height: 60 },
    ],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 03 — WARP: a full wall blocks the room; the teleporter is the way across.
  {
    id: 3,
    title: 'CHAMBER 03 // WARP GATE',
    biome: 'foundry',
    parLoops: 2,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 11,
    switches: [{ id: 's1', x: 170, y: 150, radius: 28, holdDurationSec: 2.0 }],
    walls: [{ x: 400, y: 66, width: 30, height: 428 }],
    water: [],
    lasers: [],
    teleporters: [{ id: 't1', ax: 300, ay: 280, bx: 560, by: 280, radius: 24 }],
    orbs: [],
    bots: [],
  },
  // 04 — DRIFT: asteroid-style hazards wander the room (same path every loop).
  {
    id: 4,
    title: 'CHAMBER 04 // ASTEROID DRIFT',
    biome: 'orbital',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 245, width: 54, height: 70 },
    loopDurationSec: 10,
    switches: [{ id: 's1', x: 400, y: 150, radius: 28, holdDurationSec: 2.5 }],
    walls: [],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [
      { id: 'b1', x: 620, y: 400, radius: 16, dirX: 0.8, dirY: 0.6 },
      { id: 'b2', x: 250, y: 120, radius: 16, dirX: -0.6, dirY: 0.8 },
      { id: 'b3', x: 620, y: 110, radius: 18, dirX: 0.7, dirY: -0.7 },
    ],
    botSpeed: 95,
  },
  // 05 — RESONANCE: a BLUE echo-only pad forces a loop to be dedicated to it.
  {
    id: 5,
    title: 'CHAMBER 05 // RESONANCE',
    biome: 'archive',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 11,
    switches: [
      { id: 's1', x: 230, y: 160, radius: 28, holdDurationSec: 2.5 },
      { id: 's2', x: 570, y: 360, radius: 28, holdDurationSec: 0, echoOnly: true },
    ],
    walls: [{ x: 400, y: 200, width: 26, height: 240 }],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 06 — TWIN GATES: win by standing in the REAL gate while an ECHO holds the ECHO gate.
  {
    id: 6,
    title: 'CHAMBER 06 // TWIN GATES',
    biome: 'foundry',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 280 },
    exitPos: { x: 365, y: 360, width: 70, height: 70 },
    echoGatePos: { x: 365, y: 110, width: 70, height: 70 },
    winCondition: 'echoGate',
    loopDurationSec: 11,
    switches: [],
    walls: [],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 07 — CHAIN REACTION: the pads are NUMBERED. Trip them in order.
  {
    id: 7,
    title: 'CHAMBER 07 // CHAIN REACTION',
    biome: 'overgrown',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 11,
    switches: [
      { id: 's1', x: 240, y: 360, radius: 28, holdDurationSec: 0 },
      { id: 's2', x: 450, y: 190, radius: 28, holdDurationSec: 0 },
    ],
    switchSequence: ['s1', 's2'],
    walls: [],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 08 — ORB SWEEP: collect every GOLD orb, then reach the exit in the same loop.
  {
    id: 8,
    title: 'CHAMBER 08 // ORB SWEEP',
    biome: 'orbital',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 245, width: 54, height: 70 },
    loopDurationSec: 12,
    switches: [],
    walls: [{ x: 400, y: 230, width: 22, height: 170 }],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [
      { id: 'o1', x: 280, y: 150, radius: 14 },
      { id: 'o2', x: 460, y: 360, radius: 14 },
      { id: 'o3', x: 620, y: 150, radius: 14 },
    ],
    bots: [],
  },
  // 09 — LASER GRID: timed beams sweep the room; hold the pad, then thread them.
  {
    id: 9,
    title: 'CHAMBER 09 // LASER GRID',
    biome: 'foundry',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 12,
    switches: [{ id: 's1', x: 170, y: 150, radius: 28, holdDurationSec: 2.5 }],
    walls: [],
    water: [],
    lasers: [
      { x1: 120, y1: 270, x2: 680, y2: 270, cycleSec: 3.4, activeRatio: 0.45 },
      { x1: 430, y1: 90, x2: 430, y2: 430, cycleSec: 3.4, activeRatio: 0.45 },
    ],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 10 — CASCADE: a three-step pad chain threaded past a timed beam.
  {
    id: 10,
    title: 'CHAMBER 10 // CASCADE',
    biome: 'overgrown',
    parLoops: 3,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 130, width: 54, height: 70 },
    loopDurationSec: 12,
    switches: [
      { id: 's1', x: 170, y: 160, radius: 28, holdDurationSec: 0 },
      { id: 's2', x: 400, y: 300, radius: 28, holdDurationSec: 0 },
      { id: 's3', x: 640, y: 160, radius: 28, holdDurationSec: 0 },
    ],
    switchSequence: ['s1', 's2', 's3'],
    walls: [],
    water: [],
    lasers: [{ x1: 520, y1: 90, x2: 520, y2: 430, cycleSec: 3.0, activeRatio: 0.4 }],
    teleporters: [],
    orbs: [],
    bots: [],
  },
  // 11 — DEEP CROSSING: water splits the chamber; teleport across to sweep orbs.
  {
    id: 11,
    title: 'CHAMBER 11 // DEEP CROSSING',
    biome: 'floodway',
    parLoops: 4,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 380, width: 54, height: 70 },
    loopDurationSec: 13,
    switches: [],
    walls: [],
    water: [
      { id: 'w1', x: 14, y: 250, width: 340, height: 60 },
      { id: 'w2', x: 446, y: 250, width: 340, height: 60 },
    ],
    lasers: [],
    teleporters: [{ id: 't1', ax: 300, ay: 150, bx: 560, by: 150, radius: 24 }],
    orbs: [
      { id: 'o1', x: 200, y: 130, radius: 14 },
      { id: 'o2', x: 640, y: 130, radius: 14 },
    ],
    bots: [],
  },
  // 12 — ECHO CROWN: the finale. Ordered pads, gold orbs and drifting bots.
  {
    id: 12,
    title: 'CHAMBER 12 // ECHO CROWN',
    biome: 'orbital',
    parLoops: 4,
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos: { x: 690, y: 245, width: 54, height: 70 },
    loopDurationSec: 14,
    switches: [
      { id: 's1', x: 170, y: 150, radius: 28, holdDurationSec: 0 },
      { id: 's2', x: 640, y: 150, radius: 28, holdDurationSec: 0 },
      { id: 's3', x: 400, y: 360, radius: 28, holdDurationSec: 0 },
    ],
    switchSequence: ['s1', 's2', 's3'],
    walls: [],
    water: [],
    lasers: [],
    teleporters: [],
    orbs: [
      { id: 'o1', x: 200, y: 370, radius: 14 },
      { id: 'o2', x: 400, y: 160, radius: 14 },
      { id: 'o3', x: 620, y: 370, radius: 14 },
    ],
    bots: [
      { id: 'b1', x: 300, y: 250, radius: 16, dirX: 0.7, dirY: 0.7 },
      { id: 'b2', x: 540, y: 250, radius: 16, dirX: -0.7, dirY: 0.7 },
    ],
    botSpeed: 95,
  },
];

// 13 — DAILY DRIFT: the rotating daily spotlight chamber. It fuses water,
// a timed laser, drifting bots and the echo-gate win condition. Hazard
// placement re-seeds every day, so the puzzle shifts from one day to the next.
export const DAILY_CHAMBER: RoomConfig = {
  id: 13,
  title: 'DAILY // DRIFT GATE',
  biome: 'orbital',
  parLoops: 3,
  width: 800,
  height: 520,
  spawn: { x: 110, y: 440 },
  exitPos: { x: 365, y: 380, width: 70, height: 70 },
  echoGatePos: { x: 365, y: 90, width: 70, height: 70 },
  winCondition: 'echoGate',
  loopDurationSec: 12,
  switches: [],
  walls: [],
  water: [
    { id: 'w1', x: 14, y: 250, width: 340, height: 50 },
    { id: 'w2', x: 446, y: 250, width: 340, height: 50 },
  ],
  lasers: [{ x1: 140, y1: 205, x2: 660, y2: 205, cycleSec: 3.6, activeRatio: 0.42 }],
  teleporters: [],
  orbs: [],
  bots: [
    { id: 'b1', x: 620, y: 400, radius: 16, dirX: 0.8, dirY: 0.6 },
    { id: 'b2', x: 200, y: 140, radius: 16, dirX: -0.6, dirY: 0.8 },
  ],
  botSpeed: 100,
};

export type RunMode = 'adventure' | 'daily';

export interface DailyRunSubmission {
  dateKey: string; // e.g. "2026-12-07"
  mode: RunMode; // 'adventure' (12 chambers) or 'daily' (single spotlight chamber)
  loopsPerRoom: number[];
  timePerRoom: number[]; // seconds spent per chamber (drives the time-trial bonus)
  totalLoops: number;
  totalPar: number;
  modifiers: ModifierId[];
}

export interface LeaderboardEntry {
  username: string;
  score: number;
}

export interface DailyStatsResponse {
  dateKey: string;
  seed: number;
  totalPar: number;
  playerBestLoops: number | null;
  playerRunsToday: number;
  playerBestScore: number | null;
  communityClears: number;
  communityAvgLoops: number | null;
  communityAvgScore: number | null;
  communityTopScores: LeaderboardEntry[];
  source: 'server' | 'local-fallback';
}