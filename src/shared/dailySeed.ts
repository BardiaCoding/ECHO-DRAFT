// src/shared/dailySeed.ts
import {
  DAILY_CHAMBER,
  DEFAULT_ROOMS,
  MODIFIER_POOL,
  type ModifierDef,
  type RoomConfig,
} from './echoTypes';

const SCORE_PER_LOOP_SAVED = 500;
const COMPLETION_BONUS = 1000;
const TIME_BONUS_PER_SEC = 30;

export function getUtcDateKey(date = new Date()): string {
  return date.toISOString().slice(0, 10); // YYYY-MM-DD
}

export function dateKeyToSeed(dateKey: string): number {
  let hash = 2166136261;
  for (let i = 0; i < dateKey.length; i += 1) {
    hash ^= dateKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash >>> 0);
}

export function seededRng(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

// Re-seeds a single room's hazards from the day's RNG. Laser phases and bot
// drift directions change daily but stay identical every loop, so echo
// planning remains deterministic within a day.
function seedRoom(room: RoomConfig, rng: () => number): RoomConfig {
  return {
    ...room,
    lasers: room.lasers.map((laser) => ({
      ...laser,
      phaseOffsetSec: Number((rng() * laser.cycleSec).toFixed(2)),
    })),
    bots: room.bots.map((bot) => {
      const angle = rng() * Math.PI * 2;
      return { ...bot, dirX: Math.cos(angle), dirY: Math.sin(angle) };
    }),
  };
}

export function getDailyRoomsAndModifiers(dateKey: string): {
  seed: number;
  rooms: RoomConfig[];
  modifiers: ModifierDef[];
} {
  const seed = dateKeyToSeed(dateKey);
  const rng = seededRng(seed);

  const rooms = DEFAULT_ROOMS.map((room) => seedRoom(room, rng));

  const shuffledMods = [...MODIFIER_POOL];
  for (let i = shuffledMods.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const current = shuffledMods[i];
    const swapTarget = shuffledMods[j];
    if (current && swapTarget) {
      shuffledMods[i] = swapTarget;
      shuffledMods[j] = current;
    }
  }

  return { seed, rooms, modifiers: shuffledMods };
}

// The rotating "daily" spotlight: one seeded chamber that fuses water, a timed
// laser, drifting bots and the echo-gate win condition into a fresh puzzle.
export function getDailyChamber(dateKey: string): RoomConfig {
  return seedRoom(DAILY_CHAMBER, seededRng(dateKeyToSeed(dateKey)));
}

// Total loops needed to reach par across a set of rooms.
export function getRoomsParTotal(rooms: RoomConfig[]): number {
  return rooms.reduce((sum, room) => sum + room.parLoops, 0);
}

export function computeChamberScore(loops: number, parLoops: number): number {
  return Math.max(0, parLoops + 1 - loops) * SCORE_PER_LOOP_SAVED;
}

export function computeChamberTimeBonus(
  timeUsedSec: number,
  parLoops: number,
  loopDurationSec: number
): number {
  const budget = parLoops * loopDurationSec;
  return Math.max(0, Math.round(budget - timeUsedSec)) * TIME_BONUS_PER_SEC;
}

export function computeRunScore(
  loopsPerRoom: number[],
  rooms: RoomConfig[],
  timePerRoom: number[] = []
): number {
  let score = loopsPerRoom.reduce((sum, loops, i) => {
    const room = rooms[i];
    const par = room?.parLoops ?? 2;
    let chamberScore = computeChamberScore(loops, par);
    const timeUsed = timePerRoom[i];
    if (room && typeof timeUsed === 'number') {
      chamberScore += computeChamberTimeBonus(timeUsed, par, room.loopDurationSec);
    }
    return sum + chamberScore;
  }, 0);
  if (rooms.length > 0 && loopsPerRoom.length >= rooms.length) {
    score += COMPLETION_BONUS;
  }
  return score;
}
