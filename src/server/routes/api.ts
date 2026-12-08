import { Hono } from 'hono';
import { context, redis, reddit } from '@devvit/web/server';
import {
  computeRunScore,
  getDailyChamber,
  getDailyRoomsAndModifiers,
  getRoomsParTotal,
  getUtcDateKey,
} from '../../shared/dailySeed';
import {
  DEFAULT_ROOMS,
  type DailyRunSubmission,
  type DailyStatsResponse,
  type RunMode,
} from '../../shared/echoTypes';
import type {
  DecrementResponse,
  IncrementResponse,
  InitResponse,
} from '../../shared/api';

type ErrorResponse = {
  status: 'error';
  message: string;
};

export const api = new Hono();

// Adventure uses the full 12-chamber ramp (structure is fixed, hazards re-seed
// daily). Daily uses the single rotating spotlight chamber.
function scoringRoomsFor(mode: RunMode, dateKey: string) {
  return mode === 'daily' ? [getDailyChamber(dateKey)] : DEFAULT_ROOMS;
}

async function getDailyStats(
  dateKey: string,
  username: string,
  mode: RunMode
): Promise<DailyStatsResponse> {
  const { seed } = getDailyRoomsAndModifiers(dateKey);
  const totalPar = getRoomsParTotal(scoringRoomsFor(mode, dateKey));
  const prefix = `echo-draft:${dateKey}:${mode}`;

  const clearsKey = `${prefix}:clears`;
  const loopSumKey = `${prefix}:loopSum`;
  const scoreSumKey = `${prefix}:scoreSum`;
  const scoreKey = `${prefix}:scores`;
  const playerHashKey = `${prefix}:players`;

  const [clearsRaw, loopSumRaw, scoreSumRaw, playerRaw, topRows] = await Promise.all([
    redis.get(clearsKey),
    redis.get(loopSumKey),
    redis.get(scoreSumKey),
    redis.hGet(playerHashKey, username),
    redis.zRange(scoreKey, 0, 2, { by: 'rank', reverse: true }),
  ]);

  const communityClears = clearsRaw ? Number.parseInt(clearsRaw, 10) || 0 : 0;
  const loopSum = loopSumRaw ? Number.parseInt(loopSumRaw, 10) || 0 : 0;
  const scoreSum = scoreSumRaw ? Number.parseInt(scoreSumRaw, 10) || 0 : 0;
  const playerData = playerRaw
    ? (JSON.parse(playerRaw) as { bestLoops: number; runs: number; bestScore?: number })
    : null;

  const playerBestScore =
    playerData && typeof playerData.bestScore === 'number' ? playerData.bestScore : null;

  return {
    dateKey,
    seed,
    totalPar,
    playerBestLoops: playerData ? playerData.bestLoops : null,
    playerRunsToday: playerData ? playerData.runs : 0,
    playerBestScore,
    communityClears,
    communityAvgLoops:
      communityClears > 0 ? Number((loopSum / communityClears).toFixed(1)) : null,
    communityAvgScore:
      communityClears > 0 ? Number((scoreSum / communityClears).toFixed(0)) : null,
    communityTopScores: topRows.map((row) => ({ username: row.member, score: row.score })),
    source: 'server',
  };
}

api.get('/daily', async (c) => {
  const dateKey = getUtcDateKey();
  const mode: RunMode = c.req.query('mode') === 'daily' ? 'daily' : 'adventure';
  try {
    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const stats = await getDailyStats(dateKey, username, mode);
    return c.json<DailyStatsResponse>(stats, 200);
  } catch (error) {
    console.error('API /daily error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to load daily stats',
      },
      500
    );
  }
});

api.post('/daily/submit', async (c) => {
  try {
    const body = (await c.req.json()) as Partial<DailyRunSubmission>;
    const mode: RunMode = body.mode === 'daily' ? 'daily' : 'adventure';
    const dateKey =
      typeof body.dateKey === 'string' && body.dateKey.length > 0
        ? body.dateKey
        : getUtcDateKey();
    const totalLoops =
      typeof body.totalLoops === 'number' && Number.isFinite(body.totalLoops) && body.totalLoops > 0
        ? Math.round(body.totalLoops)
        : 1;

    const rawLoops = Array.isArray(body.loopsPerRoom) ? body.loopsPerRoom : [];
    const loopsPerRoom = rawLoops
      .filter((n) => typeof n === 'number' && Number.isFinite(n) && n > 0)
      .map((n) => Math.round(n));
    const rawTimes = Array.isArray(body.timePerRoom) ? body.timePerRoom : [];
    const timePerRoom = rawTimes
      .filter((n) => typeof n === 'number' && Number.isFinite(n) && n >= 0)
      .map((n) => Number(n.toFixed(2)));
    const score = computeRunScore(loopsPerRoom, scoringRoomsFor(mode, dateKey), timePerRoom);

    const username = (await reddit.getCurrentUsername()) ?? 'anonymous';
    const prefix = `echo-draft:${dateKey}:${mode}`;
    const clearsKey = `${prefix}:clears`;
    const loopSumKey = `${prefix}:loopSum`;
    const scoreSumKey = `${prefix}:scoreSum`;
    const scoreKey = `${prefix}:scores`;
    const playerHashKey = `${prefix}:players`;

    const existingRaw = await redis.hGet(playerHashKey, username);
    const existing = existingRaw
      ? (JSON.parse(existingRaw) as { bestLoops: number; runs: number; bestScore?: number })
      : { bestLoops: totalLoops, runs: 0, bestScore: 0 };

    const updated = {
      bestLoops: Math.min(existing.bestLoops, totalLoops),
      runs: existing.runs + 1,
      bestScore: Math.max(existing.bestScore ?? 0, score),
    };

    const currentTopScore = await redis.zScore(scoreKey, username);

    await Promise.all([
      redis.incrBy(clearsKey, 1),
      redis.incrBy(loopSumKey, totalLoops),
      redis.incrBy(scoreSumKey, score),
      redis.hSet(playerHashKey, { [username]: JSON.stringify(updated) }),
      currentTopScore === undefined || score > currentTopScore
        ? redis.zAdd(scoreKey, { score, member: username })
        : Promise.resolve(0),
    ]);

    const stats = await getDailyStats(dateKey, username, mode);
    return c.json<DailyStatsResponse>(stats, 200);
  } catch (error) {
    console.error('API /daily/submit error:', error);
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: error instanceof Error ? error.message : 'Failed to submit daily run',
      },
      500
    );
  }
});

api.get('/init', async (c) => {
  const { postId } = context;

  if (!postId) {
    console.error('API Init Error: postId not found in devvit context');
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required but missing from context',
      },
      400
    );
  }

  try {
    const [count, username] = await Promise.all([
      redis.get('count'),
      reddit.getCurrentUsername(),
    ]);

    return c.json<InitResponse>({
      type: 'init',
      postId: postId,
      count: count ? parseInt(count) : 0,
      username: username ?? 'anonymous',
    });
  } catch (error) {
    console.error(`API Init Error for post ${postId}:`, error);
    let errorMessage = 'Unknown error during initialization';
    if (error instanceof Error) {
      errorMessage = `Initialization failed: ${error.message}`;
    }
    return c.json<ErrorResponse>(
      { status: 'error', message: errorMessage },
      400
    );
  }
});

api.post('/increment', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', 1);
  return c.json<IncrementResponse>({
    count,
    postId,
    type: 'increment',
  });
});

api.post('/decrement', async (c) => {
  const { postId } = context;
  if (!postId) {
    return c.json<ErrorResponse>(
      {
        status: 'error',
        message: 'postId is required',
      },
      400
    );
  }

  const count = await redis.incrBy('count', -1);
  return c.json<DecrementResponse>({
    count,
    postId,
    type: 'decrement',
  });
});