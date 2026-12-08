// src/shared/tutorial.ts
import type { RoomConfig } from './echoTypes';

export type DemoWaypoint = [number, number];

export type TutorialLesson = {
  id: string;
  title: string;
  goal: string;
  // Optional autoplay solution: one waypoint list per loop. The demo steers the
  // real player entity along these points, so the normal loop/echo simulation
  // records genuine echoes. Reaching the end of a list idles until the loop ends.
  demo?: DemoWaypoint[][];
  room: RoomConfig;
};

const BASE: Omit<
  RoomConfig,
  'id' | 'title' | 'parLoops' | 'spawn' | 'exitPos' | 'switches'
> = {
  width: 800,
  height: 520,
  loopDurationSec: 12,
  walls: [],
  water: [],
  lasers: [],
  teleporters: [],
  orbs: [],
  bots: [],
};

// One mechanism per lesson, ordered from simplest to most advanced. The player
// must clear each lesson before the next is revealed (skippable at any time).
export const TUTORIAL_LESSONS: TutorialLesson[] = [
  {
    id: 'move',
    title: '01 // MOVEMENT',
    goal: 'Move with your controls and step into the green EXIT gate.',
    demo: [[[400, 400], [717, 280]]],
    room: {
      ...BASE,
      id: 101,
      title: 'TUTORIAL // MOVEMENT',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 245, width: 54, height: 70 },
      switches: [],
    },
  },
  {
    id: 'echoes',
    title: '02 // SWITCHES & ECHOES',
    goal:
      'The GOLD pad opens the exit, but you cannot stand on it and reach the exit at once. ' +
      'When a loop ends your recorded path becomes an ECHO that repeats it — record yourself ' +
      'holding the pad, then escape on the next loop.',
    demo: [[[200, 160]], [[717, 155]]],
    room: {
      ...BASE,
      id: 102,
      title: 'TUTORIAL // ECHOES',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 120, width: 54, height: 70 },
      switches: [{ id: 's1', x: 200, y: 160, radius: 28, holdDurationSec: 0 }],
    },
  },
  {
    id: 'echoOnly',
    title: '03 // ECHO-ONLY PADS',
    goal:
      'BLUE pads are ECHO-ONLY — only an echo can trip them. Record a loop that ends standing ' +
      'on the blue pad, then use your next loop to hold the GOLD pad and reach the exit.',
    demo: [[[250, 380]], [[400, 150], [717, 165]]],
    room: {
      ...BASE,
      id: 103,
      title: 'TUTORIAL // RESONANCE',
      parLoops: 3,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 130, width: 54, height: 70 },
      switches: [
        { id: 's1', x: 400, y: 150, radius: 28, holdDurationSec: 2.5 },
        { id: 's2', x: 250, y: 380, radius: 28, holdDurationSec: 0, echoOnly: true },
      ],
    },
  },
  {
    id: 'orbs',
    title: '04 // COLLECT THE ORBS',
    goal:
      'GOLD orbs must ALL be collected by YOU — echoes cannot grab them, and they reset every ' +
      'loop. Sweep every orb, then reach the exit in the same loop.',
    demo: [[[300, 150], [560, 360], [717, 280]]],
    room: {
      ...BASE,
      id: 104,
      title: 'TUTORIAL // ORBS',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 245, width: 54, height: 70 },
      switches: [],
      orbs: [
        { id: 'o1', x: 300, y: 150, radius: 14 },
        { id: 'o2', x: 560, y: 360, radius: 14 },
      ],
    },
  },
  {
    id: 'sequence',
    title: '05 // PAD SEQUENCE',
    goal:
      'When pads are numbered, trip them in ORDER. A charged pad stays lit for a moment, so keep ' +
      'the chain going from one to the next.',
    demo: [[[200, 180], [600, 180], [717, 280]]],
    room: {
      ...BASE,
      id: 105,
      title: 'TUTORIAL // SEQUENCE',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 245, width: 54, height: 70 },
      switches: [
        { id: 's1', x: 200, y: 180, radius: 28, holdDurationSec: 3.0 },
        { id: 's2', x: 600, y: 180, radius: 28, holdDurationSec: 3.0 },
      ],
      switchSequence: ['s1', 's2'],
    },
  },
  {
    id: 'teleport',
    title: '06 // TELEPORTERS',
    goal:
      'A wall splits this room. Step onto a PURPLE pad (TP) to warp instantly to its linked twin ' +
      'on the other side.',
    demo: [[[300, 280], [717, 165]]],
    room: {
      ...BASE,
      id: 106,
      title: 'TUTORIAL // WARP',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 130, width: 54, height: 70 },
      switches: [],
      walls: [{ x: 400, y: 66, width: 30, height: 428 }],
      teleporters: [{ id: 't1', ax: 300, ay: 280, bx: 560, by: 280, radius: 24 }],
    },
  },
  {
    id: 'water',
    title: '07 // WATER',
    goal:
      'BLUE water is impassable — neither you nor your echoes can cross it. Route your way ' +
      'through the gaps to reach the exit.',
    demo: [[[380, 430], [400, 275], [400, 170], [717, 165]]],
    room: {
      ...BASE,
      id: 107,
      title: 'TUTORIAL // WATER',
      parLoops: 2,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 130, width: 54, height: 70 },
      switches: [],
      water: [
        { id: 'w1', x: 14, y: 250, width: 340, height: 50 },
        { id: 'w2', x: 446, y: 250, width: 340, height: 50 },
      ],
    },
  },
  {
    id: 'bots',
    title: '08 // PATROL BOTS',
    goal:
      'Grey BOTS drift like asteroids along the same path every loop. Touch one and you are ' +
      'knocked back to the start — thread the gaps in their route.',
    demo: [[[717, 280]]],
    room: {
      ...BASE,
      id: 108,
      title: 'TUTORIAL // BOTS',
      parLoops: 3,
      spawn: { x: 110, y: 440 },
      exitPos: { x: 690, y: 245, width: 54, height: 70 },
      switches: [],
      bots: [
        { id: 'b1', x: 620, y: 400, radius: 16, dirX: 0.8, dirY: 0.6 },
        { id: 'b2', x: 250, y: 120, radius: 16, dirX: -0.6, dirY: 0.8 },
      ],
      botSpeed: 95,
    },
  },
  {
    id: 'echoGate',
    title: '09 // ECHO GATES',
    goal:
      'ECHO GATES come in pairs. This room opens only while YOU stand in the REAL gate and an ' +
      'ECHO holds the ECHO gate at the same time — so record a trip to the echo gate first.',
    demo: [[[400, 145]], [[400, 395]]],
    room: {
      ...BASE,
      id: 109,
      title: 'TUTORIAL // ECHO GATES',
      parLoops: 3,
      spawn: { x: 110, y: 280 },
      exitPos: { x: 365, y: 360, width: 70, height: 70 },
      echoGatePos: { x: 365, y: 110, width: 70, height: 70 },
      winCondition: 'echoGate',
      switches: [],
    },
  },
];
