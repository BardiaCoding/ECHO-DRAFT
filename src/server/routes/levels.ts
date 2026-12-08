import { Hono } from 'hono';
import { redis, reddit } from '@devvit/web/server';
import type {
  BotDef,
  LaserDef,
  OrbDef,
  RoomConfig,
  SwitchDef,
  TeleporterDef,
  WallDef,
  WaterDef,
} from '../../shared/echoTypes';
import type {
  CustomLevel,
  CustomLevelSummary,
  LevelListResponse,
  SaveLevelRequest,
  SaveLevelResponse,
} from '../../shared/levelTypes';

type ErrorResponse = { status: 'error'; message: string };

export const levels = new Hono();

const LEVEL_KEY_PREFIX = 'echo-draft:level:';
const LEVEL_INDEX_KEY = 'echo-draft:levels:index'; // zset: score = createdAt, member = id
const MAX_LEVELS = 500;
const MAX_ROOM_JSON = 20_000;

function num(v: unknown, min: number, max: number, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.min(max, Math.max(min, v))
    : fallback;
}

function str(v: unknown, maxLen: number, fallback: string): string {
  return typeof v === 'string' ? v.slice(0, maxLen) : fallback;
}

function sanitizeSwitch(v: unknown, i: number): SwitchDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  return {
    id: str(o.id, 24, `s${i}`),
    x: num(o.x, 0, 800, 400),
    y: num(o.y, 60, 520, 300),
    radius: num(o.radius, 10, 60, 28),
    holdDurationSec: num(o.holdDurationSec, 0, 10, 0),
    echoOnly: o.echoOnly === true,
  };
}

function sanitizeWall(v: unknown): WallDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const width = num(o.width, 4, 800, 40);
  const height = num(o.height, 4, 520, 20);
  return {
    x: num(o.x, 0, 800 - width, 100),
    y: num(o.y, 60, 520 - height, 100),
    width,
    height,
  };
}

function sanitizeWater(v: unknown, i: number): WaterDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const width = num(o.width, 8, 800, 100);
  const height = num(o.height, 8, 520, 40);
  return {
    id: str(o.id, 24, `w${i}`),
    x: num(o.x, 0, 800 - width, 100),
    y: num(o.y, 60, 520 - height, 200),
    width,
    height,
  };
}

function sanitizeLaser(v: unknown): LaserDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const x1 = num(o.x1, 0, 800, 100);
  const y1 = num(o.y1, 0, 520, 200);
  const x2 = num(o.x2, 0, 800, 700);
  const y2 = num(o.y2, 0, 520, 200);
  if (x1 === x2 && y1 === y2) return null;
  return {
    x1,
    y1,
    x2,
    y2,
    cycleSec: num(o.cycleSec, 1.5, 10, 3.4),
    activeRatio: num(o.activeRatio, 0.1, 0.9, 0.45),
    phaseOffsetSec: num(o.phaseOffsetSec, 0, 10, 0),
  };
}

function sanitizeTeleporter(v: unknown, i: number): TeleporterDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  return {
    id: str(o.id, 24, `t${i}`),
    ax: num(o.ax, 0, 800, 200),
    ay: num(o.ay, 0, 520, 300),
    bx: num(o.bx, 0, 800, 600),
    by: num(o.by, 0, 520, 300),
    radius: num(o.radius, 10, 60, 24),
  };
}

function sanitizeOrb(v: unknown, i: number): OrbDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  return {
    id: str(o.id, 24, `o${i}`),
    x: num(o.x, 0, 800, 400),
    y: num(o.y, 0, 520, 260),
    radius: num(o.radius, 6, 40, 14),
  };
}

function sanitizeBot(v: unknown, i: number): BotDef | null {
  if (typeof v !== 'object' || v === null) return null;
  const o = v as Record<string, unknown>;
  const dirLen = Math.hypot(num(o.dirX, -1, 1, 1), num(o.dirY, -1, 1, 0)) || 1;
  return {
    id: str(o.id, 24, `b${i}`),
    x: num(o.x, 0, 800, 400),
    y: num(o.y, 0, 520, 260),
    radius: num(o.radius, 6, 50, 16),
    dirX: num(o.dirX, -1, 1, 1) / dirLen,
    dirY: num(o.dirY, -1, 1, 0) / dirLen,
  };
}

function sanitizeRoom(input: unknown): RoomConfig | null {
  if (typeof input !== 'object' || input === null) return null;
  const o = input as Record<string, unknown>;

  const rawExit = typeof o.exitPos === 'object' && o.exitPos !== null ? (o.exitPos as Record<string, unknown>) : {};
  const exitWidth = num(rawExit.width, 20, 200, 54);
  const exitHeight = num(rawExit.height, 20, 200, 70);
  const exitPos = {
    x: num(rawExit.x, 0, 800 - exitWidth, 690),
    y: num(rawExit.y, 0, 520 - exitHeight, 245),
    width: exitWidth,
    height: exitHeight,
  };

  const hasEchoGate = typeof o.echoGatePos === 'object' && o.echoGatePos !== null;
  const rawGate = hasEchoGate ? (o.echoGatePos as Record<string, unknown>) : {};
  const gateWidth = num(rawGate.width, 20, 200, 70);
  const gateHeight = num(rawGate.height, 20, 200, 70);
  const echoGatePos = hasEchoGate
    ? {
        x: num(rawGate.x, 0, 800 - gateWidth, 365),
        y: num(rawGate.y, 0, 520 - gateHeight, 110),
        width: gateWidth,
        height: gateHeight,
      }
    : null;

  const room: RoomConfig = {
    id: Math.floor(num(o.id, 1, 999999, Date.now() % 100000)),
    title: str(o.title, 60, 'CUSTOM CHAMBER'),
    parLoops: Math.round(num(o.parLoops, 1, 10, 3)),
    width: 800,
    height: 520,
    spawn: { x: 110, y: 440 },
    exitPos,
    loopDurationSec: num(o.loopDurationSec, 4, 30, 12),
    switches: (Array.isArray(o.switches) ? o.switches.slice(0, 16) : [])
      .map(sanitizeSwitch)
      .filter((s): s is SwitchDef => s !== null),
    walls: (Array.isArray(o.walls) ? o.walls.slice(0, 60) : [])
      .map(sanitizeWall)
      .filter((w): w is WallDef => w !== null),
    water: (Array.isArray(o.water) ? o.water.slice(0, 30) : [])
      .map(sanitizeWater)
      .filter((w): w is WaterDef => w !== null),
    lasers: (Array.isArray(o.lasers) ? o.lasers.slice(0, 16) : [])
      .map(sanitizeLaser)
      .filter((l): l is LaserDef => l !== null),
    teleporters: (Array.isArray(o.teleporters) ? o.teleporters.slice(0, 8) : [])
      .map(sanitizeTeleporter)
      .filter((t): t is TeleporterDef => t !== null),
    orbs: (Array.isArray(o.orbs) ? o.orbs.slice(0, 16) : [])
      .map(sanitizeOrb)
      .filter((orb): orb is OrbDef => orb !== null),
    bots: (Array.isArray(o.bots) ? o.bots.slice(0, 12) : [])
      .map(sanitizeBot)
      .filter((b): b is BotDef => b !== null),
    botSpeed: num(o.botSpeed, 40, 200, 95),
    winCondition: echoGatePos ? 'echoGate' : 'switches',
    biome: 'archive',
  };
  if (echoGatePos) {
    room.echoGatePos = echoGatePos;
  }

  // No win condition elements at all = trivially winnable, still allowed.
  return room;
}

levels.post('/', async (c) => {
  try {
    const body = (await c.req.json()) as Partial<SaveLevelRequest>;
    const name = str(body.name, 40, '').trim();
    if (!name) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Level needs a name' }, 400);
    }

    const room = sanitizeRoom(body.room);
    if (!room) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Invalid room data' }, 400);
    }
    const entityCount =
      room.switches.length +
      room.walls.length +
      room.water.length +
      room.lasers.length +
      room.teleporters.length +
      room.orbs.length +
      room.bots.length;
    if (entityCount === 0) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Level is empty — place some objects first' }, 400);
    }
    if (JSON.stringify(room).length > MAX_ROOM_JSON) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Room data too large' }, 400);
    }

    const author = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
    const createdAt = Date.now();

    const level: CustomLevel = { id, name, author, room, plays: 0, createdAt };

    // Trim index if it exceeds the cap (removes oldest by score).
    const count = await redis.zCard(LEVEL_INDEX_KEY);
    if (count >= MAX_LEVELS) {
      await redis.zRemRangeByRank(LEVEL_INDEX_KEY, 0, count - MAX_LEVELS);
    }

    await Promise.all([
      redis.set(`${LEVEL_KEY_PREFIX}${id}`, JSON.stringify(level)),
      redis.zAdd(LEVEL_INDEX_KEY, { score: createdAt, member: id }),
    ]);

    return c.json<SaveLevelResponse>({ id }, 200);
  } catch (error) {
    console.error('API /levels save error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: error instanceof Error ? error.message : 'Failed to save level' },
      500
    );
  }
});

levels.get('/', async (c) => {
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const rows = await redis.zRange(LEVEL_INDEX_KEY, 0, 199, { by: 'rank', reverse: true });
    const ids = rows.map((r) => r.member);
    if (ids.length === 0) {
      return c.json<LevelListResponse>({ levels: [] }, 200);
    }

    const rawLevels = await Promise.all(ids.map((id) => redis.get(`${LEVEL_KEY_PREFIX}${id}`)));
    const levelList: CustomLevelSummary[] = [];
    for (const raw of rawLevels) {
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw) as CustomLevel;
        levelList.push({
          id: parsed.id,
          name: parsed.name,
          author: parsed.author,
          plays: parsed.plays ?? 0,
          createdAt: parsed.createdAt ?? 0,
          mine: parsed.author === username,
        });
      } catch {
        // Skip corrupt entries.
      }
    }

    return c.json<LevelListResponse>({ levels: levelList }, 200);
  } catch (error) {
    console.error('API /levels list error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: error instanceof Error ? error.message : 'Failed to list levels' },
      500
    );
  }
});

levels.get('/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const raw = await redis.get(`${LEVEL_KEY_PREFIX}${id}`);
    if (!raw) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Level not found' }, 404);
    }
    const level = JSON.parse(raw) as CustomLevel;
    return c.json<CustomLevel>(level, 200);
  } catch (error) {
    console.error('API /levels/:id error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: error instanceof Error ? error.message : 'Failed to load level' },
      500
    );
  }
});

levels.delete('/:id', async (c) => {
  try {
    const id = c.req.param('id');
    const key = `${LEVEL_KEY_PREFIX}${id}`;
    const raw = await redis.get(key);
    if (!raw) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Level not found' }, 404);
    }
    const level = JSON.parse(raw) as CustomLevel;
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    if (level.author !== username) {
      return c.json<ErrorResponse>({ status: 'error', message: 'You can only delete your own levels' }, 403);
    }
    await Promise.all([redis.del(key), redis.zRem(LEVEL_INDEX_KEY, [id])]);
    return c.json<{ status: 'ok' }>({ status: 'ok' }, 200);
  } catch (error) {
    console.error('API /levels/:id delete error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: error instanceof Error ? error.message : 'Failed to delete level' },
      500
    );
  }
});

levels.post('/:id/play', async (c) => {
  try {
    const id = c.req.param('id');
    const key = `${LEVEL_KEY_PREFIX}${id}`;
    const raw = await redis.get(key);
    if (!raw) {
      return c.json<ErrorResponse>({ status: 'error', message: 'Level not found' }, 404);
    }
    const level = JSON.parse(raw) as CustomLevel;
    level.plays = (level.plays ?? 0) + 1;
    await redis.set(key, JSON.stringify(level));
    return c.json<{ plays: number }>({ plays: level.plays }, 200);
  } catch (error) {
    console.error('API /levels/:id/play error:', error);
    return c.json<ErrorResponse>(
      { status: 'error', message: error instanceof Error ? error.message : 'Failed to record play' },
      500
    );
  }
});
