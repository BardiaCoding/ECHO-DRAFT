// src/client/scenes/LevelEditorScene.ts
import Phaser from 'phaser';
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
import { sfx } from '../audio/synthSfx';
import { fitCamera } from './scaleHelper';

const COLOR = {
  paper: 0xf4efe6,
  card: 0xfbf8f2,
  cardHover: 0xf0c987,
  ink: '#1e242b',
  inkNum: 0x1e242b,
  brass: '#c87d20',
  muted: '#4a5568',
  active: 0x2f855a,
  echo: 0x2b6cb0,
  echoSoft: 0x90cdf4,
  laser: 0xd64545,
  teleport: 0x7c3aed,
  orb: 0xdd8f16,
  water: 0x2f6fb0,
  waterSoft: 0x9ecdf1,
  bot: 0x6b6f7d,
  wall: 0x1e242b,
};

type ToolId =
  | 'move'
  | 'switch'
  | 'wall'
  | 'water'
  | 'laser'
  | 'teleporter'
  | 'orb'
  | 'bot'
  | 'exit'
  | 'echogate'
  | 'erase';

type Rect = { x: number; y: number; width: number; height: number };

type Draft = {
  switches: SwitchDef[];
  walls: WallDef[];
  water: WaterDef[];
  lasers: LaserDef[];
  teleporters: TeleporterDef[];
  orbs: OrbDef[];
  bots: BotDef[];
  exitPos: Rect;
  echoGatePos: Rect | null;
  parLoops: number;
  loopDurationSec: number;
};

type DragState =
  | { kind: 'rect'; tool: 'wall' | 'water'; x0: number; y0: number; x1: number; y1: number }
  | { kind: 'laser'; x0: number; y0: number; x1: number; y1: number }
  | {
      kind: 'move';
      objKind: 'switch' | 'wall' | 'water' | 'orb' | 'bot' | 'laser' | 'teleporter' | 'exit' | 'echogate';
      index: number;
      part: 'body' | 'a' | 'b' | 'p1' | 'p2';
      grabDX: number;
      grabDY: number;
      origX: number;
      origY: number;
    }
  | null;

const TOOLS: { id: ToolId; label: string; hint: string }[] = [
  { id: 'move', label: 'MOVE', hint: 'Drag placed objects' },
  { id: 'switch', label: 'PAD', hint: 'Click to place a switch' },
  { id: 'wall', label: 'WALL', hint: 'Drag to draw a wall' },
  { id: 'water', label: 'WATER', hint: 'Drag to draw water' },
  { id: 'laser', label: 'LASER', hint: 'Drag to draw a beam' },
  { id: 'teleporter', label: 'TP', hint: 'Click A then B' },
  { id: 'orb', label: 'ORB', hint: 'Click to place' },
  { id: 'bot', label: 'BOT', hint: 'Click to place' },
  { id: 'exit', label: 'EXIT', hint: 'Click to place gate' },
  { id: 'echogate', label: 'ECHO', hint: 'Click to place echo gate' },
  { id: 'erase', label: 'ERASE', hint: 'Click object to delete' },
];

const ARENA = { x: 96, y: 66, w: 690, h: 440 };
const PANEL = { x: 14, y: 66, w: 74, h: 440 };
const TOOL_VIEW_COUNT = 9;
const TOOL_BTN_H = 34; // button height + gap

// Survives scene shutdown so TEST → back to editor restores the draft.
let savedDraft: { draft: Draft; name: string; counters: { s: number; w: number; l: number; t: number; o: number; b: number } } | null = null;

export class LevelEditorScene extends Phaser.Scene {
  private draft: Draft = this.freshDraft();
  private moveSnapshot: Draft | null = null;
  private tool: ToolId = 'move';
  private toolScroll = 0;
  private drag: DragState = null;
  private pendingTpA: { x: number; y: number } | null = null;
  private levelName = 'UNTITLED LEVEL';
  private counters = { s: 0, w: 0, l: 0, t: 0, o: 0, b: 0 };

  private canvasG!: Phaser.GameObjects.Graphics;
  private hudText!: Phaser.GameObjects.Text;
  private hintText!: Phaser.GameObjects.Text;
  private nameText!: Phaser.GameObjects.Text;
  private toolButtons: { id: ToolId; rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = [];
  private actionButtons: { id: string; rect: Phaser.GameObjects.Rectangle; label: Phaser.GameObjects.Text }[] = [];
  private nameInput: HTMLInputElement | null = null;

  constructor() {
    super('LevelEditorScene');
  }

  init(): void {
    // Scene instances persist across scene.start() calls — reset everything so
    // a second visit doesn't reuse destroyed GameObjects. A draft saved by
    // TEST is restored so players don't lose their work.
    const saved = savedDraft;
    savedDraft = null;
    if (saved) {
      this.draft = saved.draft;
      this.levelName = saved.name;
      this.counters = { ...saved.counters };
    } else {
      this.draft = this.freshDraft();
      this.levelName = 'UNTITLED LEVEL';
      this.counters = { s: 0, w: 0, l: 0, t: 0, o: 0, b: 0 };
    }
    this.moveSnapshot = null;
    this.tool = 'move';
    this.toolScroll = 0;
    this.drag = null;
    this.pendingTpA = null;
    this.toolButtons = [];
    this.actionButtons = [];
    this.nameInput?.remove();
    this.nameInput = null;
  }

  private freshDraft(): Draft {
    return {
      switches: [],
      walls: [],
      water: [],
      lasers: [],
      teleporters: [],
      orbs: [],
      bots: [],
      exitPos: { x: 690, y: 245, width: 54, height: 70 },
      echoGatePos: null,
      parLoops: 3,
      loopDurationSec: 12,
    };
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLOR.paper);
    this.input.mouse?.disableContextMenu();

    this.canvasG = this.add.graphics();

    this.nameText = this.add
      .text(400, 10, this.levelName, {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    this.nameText.setInteractive({ useHandCursor: true });
    this.nameText.on('pointerdown', () => this.promptRename());

    this.hudText = this.add.text(18, 47, '', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: COLOR.muted,
    });

    this.hintText = this.add.text(400, 512, '', {
      fontFamily: 'monospace',
      fontSize: '12px',
      color: COLOR.brass,
      fontStyle: 'bold',
    })
      .setOrigin(0.5);

    this.buildToolPalette();
    this.buildActionBar();
    this.refreshHud();

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => this.onPointerDown(p));
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => this.onPointerMove(p));
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => this.onPointerUp(p));
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('MainMenu'));
  }

  private inArena(x: number, y: number): boolean {
    return x >= ARENA.x && x <= ARENA.x + ARENA.w && y >= ARENA.y && y <= ARENA.y + ARENA.h;
  }

  private clampArena(v: number, min: number, max: number): number {
    return Phaser.Math.Clamp(v, min, max);
  }

  // ---------- UI ----------

  private buildToolPalette(): void {
    // Left sidebar panel.
    this.add
      .rectangle(PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h / 2, PANEL.w, PANEL.h, COLOR.card)
      .setStrokeStyle(2, COLOR.inkNum);
    this.add
      .text(PANEL.x + PANEL.w / 2, PANEL.y + 12, 'TOOLS', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const upBtn = this.add
      .rectangle(PANEL.x + PANEL.w / 2, PANEL.y + 34, PANEL.w - 12, 24, COLOR.card)
      .setStrokeStyle(1.5, COLOR.inkNum)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(PANEL.x + PANEL.w / 2, PANEL.y + 34, '▲', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    upBtn.on('pointerdown', () => {
      sfx.switchOn();
      this.toolScroll = Math.max(0, this.toolScroll - 1);
      this.rebuildToolButtons();
    });

    this.rebuildToolButtons();

    const downBtn = this.add
      .rectangle(PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 22, PANEL.w - 12, 24, COLOR.card)
      .setStrokeStyle(1.5, COLOR.inkNum)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 22, '▼', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    downBtn.on('pointerdown', () => {
      sfx.switchOn();
      this.toolScroll = Math.min(
        TOOLS.length - TOOL_VIEW_COUNT,
        this.toolScroll + 1
      );
      this.rebuildToolButtons();
    });

    // Back button lives at the bottom of the sidebar, between the list and ▼.
    const backRect = this.add
      .rectangle(PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 58, PANEL.w - 12, 30, COLOR.inkNum)
      .setInteractive({ useHandCursor: true });
    this.add
      .text(PANEL.x + PANEL.w / 2, PANEL.y + PANEL.h - 58, '[ BACK ]', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: '#fbf8f2',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);
    backRect.on('pointerdown', () => this.onAction('back'));
  }

  private rebuildToolButtons(): void {
    for (const btn of this.toolButtons) {
      btn.rect.destroy();
      btn.label.destroy();
    }
    this.toolButtons = [];

    const listTop = PANEL.y + 52;
    const visible = TOOLS.slice(this.toolScroll, this.toolScroll + TOOL_VIEW_COUNT);

    visible.forEach((tool, idx) => {
      const y = listTop + idx * TOOL_BTN_H + TOOL_BTN_H / 2 - 2;
      const rect = this.add
        .rectangle(PANEL.x + PANEL.w / 2, y, PANEL.w - 12, 30, COLOR.card)
        .setStrokeStyle(2, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(PANEL.x + PANEL.w / 2, y, tool.label, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: COLOR.ink,
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      rect.on('pointerdown', () => {
        sfx.switchOn();
        this.tool = tool.id;
        this.refreshToolHighlight();
        this.hintText.setText(tool.hint);
      });
      this.toolButtons.push({ id: tool.id, rect, label });
    });
    this.refreshToolHighlight();
  }

  private refreshToolHighlight(): void {
    for (const btn of this.toolButtons) {
      const selected = btn.id === this.tool;
      btn.rect.setFillStyle(selected ? COLOR.active : COLOR.card);
      btn.rect.setStrokeStyle(2, selected ? COLOR.active : COLOR.inkNum);
      btn.label.setColor(selected ? '#fbf8f2' : COLOR.ink);
    }
  }

  private buildActionBar(): void {
    const defs: { id: string; label: string; x: number; y: number; w: number; bg: number; fg: string }[] = [
      { id: 'par-', label: 'LOOP -', x: 60, y: 30, w: 56, bg: COLOR.card, fg: COLOR.ink },
      { id: 'par+', label: 'LOOP +', x: 122, y: 30, w: 56, bg: COLOR.card, fg: COLOR.ink },
      { id: 'dur-', label: 'TIME -', x: 184, y: 30, w: 64, bg: COLOR.card, fg: COLOR.ink },
      { id: 'dur+', label: 'TIME +', x: 256, y: 30, w: 64, bg: COLOR.card, fg: COLOR.ink },
      { id: 'clear', label: '[ CLEAR ]', x: 640, y: 30, w: 90, bg: 0xe3dac9, fg: COLOR.ink },
      { id: 'save', label: '[ SAVE ]', x: 716, y: 30, w: 84, bg: COLOR.echo, fg: '#fbf8f2' },
      { id: 'test', label: '[ TEST ]', x: 560, y: 30, w: 72, bg: COLOR.active, fg: '#fbf8f2' },
    ];

    for (const d of defs) {
      const rect = this.add
        .rectangle(d.x, d.y, d.w, 26, d.bg)
        .setStrokeStyle(1.5, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(d.x, d.y, d.label, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: d.fg,
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      rect.on('pointerdown', () => this.onAction(d.id));
      this.actionButtons.push({ id: d.id, rect, label });
    }
  }

  private onAction(id: string): void {
    sfx.switchOn();
    switch (id) {
      case 'par-':
        this.draft.parLoops = Math.max(1, this.draft.parLoops - 1);
        break;
      case 'par+':
        this.draft.parLoops = Math.min(10, this.draft.parLoops + 1);
        break;
      case 'dur-':
        this.draft.loopDurationSec = Math.max(4, this.draft.loopDurationSec - 1);
        break;
      case 'dur+':
        this.draft.loopDurationSec = Math.min(30, this.draft.loopDurationSec + 1);
        break;
      case 'clear':
        this.draft = this.freshDraft();
        this.pendingTpA = null;
        savedDraft = null;
        break;
      case 'back':
        this.scene.start('MainMenu');
        break;
      case 'test':
        savedDraft = {
          draft: this.draft,
          name: this.levelName,
          counters: { ...this.counters },
        };
        this.scene.start('EchoSliceScene', { mode: 'custom', customRoom: this.buildRoomConfig() });
        break;
      case 'save':
        void this.saveLevel();
        break;
    }
    this.refreshHud();
  }

  private refreshHud(): void {
    this.hudText.setText(
      `LOOP LIMIT ${this.draft.parLoops}  •  ${this.draft.loopDurationSec}s per loop  •  ${this.countObjects()} objects`
    );
  }

  private countObjects(): number {
    const d = this.draft;
    return (
      d.switches.length +
      d.walls.length +
      d.water.length +
      d.lasers.length +
      d.teleporters.length +
      d.orbs.length +
      d.bots.length
    );
  }

  // ---------- Name input (DOM overlay) ----------

  private promptRename(): void {
    if (this.nameInput) return;
    const input = document.createElement('input');
    input.type = 'text';
    input.value = this.levelName === 'UNTITLED LEVEL' ? '' : this.levelName;
    input.maxLength = 40;
    input.placeholder = 'Level name...';
    input.style.cssText =
      'position:fixed;left:50%;top:44%;transform:translate(-50%,-50%);' +
      'font-family:monospace;font-size:18px;font-weight:bold;text-align:center;' +
      'padding:10px 18px;border:3px solid #1e242b;border-radius:4px;' +
      'background:#fbf8f2;color:#1e242b;width:320px;z-index:9999;';
    document.body.appendChild(input);
    this.nameInput = input;
    input.focus();
    input.select();

    const commit = () => {
      const v = input.value.trim();
      if (v) {
        this.levelName = v.toUpperCase().slice(0, 40);
        this.nameText.setText(this.levelName);
      }
      input.remove();
      this.nameInput = null;
    };
    input.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') commit();
      if (e.key === 'Escape') {
        input.remove();
        this.nameInput = null;
      }
    });
    input.addEventListener('blur', commit);
  }

  // ---------- Save ----------

  private async saveLevel(): Promise<void> {
    if (this.nameInput) {
      this.hintText.setText('Finish naming the level first');
      return;
    }
    if (this.countObjects() === 0) {
      this.hintText.setText('PLACE AT LEAST ONE OBJECT FIRST');
      return;
    }
    try {
      const res = await fetch('/api/levels', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: this.levelName, room: this.buildRoomConfig() }),
      });
      if (res.ok) {
        sfx.roomClear();
        this.hintText.setText('LEVEL SAVED TO COMMUNITY VAULT');
      } else {
        const err = (await res.json()) as { message?: string };
        this.hintText.setText(`SAVE FAILED: ${err.message ?? 'unknown'}`);
      }
    } catch {
      this.hintText.setText('SAVE FAILED: offline');
    }
  }

  private buildRoomConfig(): RoomConfig {
    const d = this.draft;
    const room: RoomConfig = {
      id: Math.floor(Math.random() * 900000) + 100000,
      title: this.levelName,
      parLoops: d.parLoops,
      width: 800,
      height: 520,
      spawn: { x: 110, y: 440 },
      exitPos: { ...d.exitPos },
      winCondition: d.echoGatePos ? 'echoGate' : 'switches',
      loopDurationSec: d.loopDurationSec,
      switches: d.switches.map((s) => ({ ...s })),
      walls: d.walls.map((w) => ({ ...w })),
      water: d.water.map((w) => ({ ...w })),
      lasers: d.lasers.map((l) => ({ ...l })),
      teleporters: d.teleporters.map((t) => ({ ...t })),
      orbs: d.orbs.map((o) => ({ ...o })),
      bots: d.bots.map((b) => ({ ...b })),
      botSpeed: 95,
      biome: 'archive',
    };
    if (d.echoGatePos) {
      room.echoGatePos = { ...d.echoGatePos };
    }
    return room;
  }

  // ---------- Pointer handling ----------

  private onPointerDown(p: Phaser.Input.Pointer): void {
    if (p.rightButtonDown()) return;
    const x = this.clampArena(p.worldX, ARENA.x, ARENA.x + ARENA.w);
    const y = this.clampArena(p.worldY, ARENA.y, ARENA.y + ARENA.h);
    if (!this.inArena(p.worldX, p.worldY)) return;

    if (this.tool === 'move') {
      const hit = this.hitTest(x, y);
      if (hit) {
        this.moveSnapshot = structuredClone(this.draft);
        this.drag = {
          kind: 'move',
          objKind: hit.objKind,
          index: hit.index,
          part: hit.part,
          grabDX: x - hit.px,
          grabDY: y - hit.py,
          origX: hit.px,
          origY: hit.py,
        };
      }
      return;
    }

    if (this.tool === 'erase') {
      const hit = this.hitTest(x, y);
      if (hit) this.eraseHit(hit);
      return;
    }

    switch (this.tool) {
      case 'switch':
        this.counters.s += 1;
        this.draft.switches.push({ id: `s${this.counters.s}`, x, y, radius: 28, holdDurationSec: 0 });
        break;
      case 'orb':
        this.counters.o += 1;
        this.draft.orbs.push({ id: `o${this.counters.o}`, x, y, radius: 14 });
        break;
      case 'bot': {
        this.counters.b += 1;
        const angle = Math.random() * Math.PI * 2;
        this.draft.bots.push({
          id: `b${this.counters.b}`,
          x,
          y,
          radius: 16,
          dirX: Math.cos(angle),
          dirY: Math.sin(angle),
        });
        break;
      }
      case 'wall':
      case 'water':
        this.drag = { kind: 'rect', tool: this.tool, x0: x, y0: y, x1: x, y1: y };
        break;
      case 'laser':
        this.drag = { kind: 'laser', x0: x, y0: y, x1: x, y1: y };
        break;
      case 'teleporter':
        if (!this.pendingTpA) {
          this.pendingTpA = { x, y };
        } else {
          this.counters.t += 1;
          this.draft.teleporters.push({
            id: `t${this.counters.t}`,
            ax: this.pendingTpA.x,
            ay: this.pendingTpA.y,
            bx: x,
            by: y,
            radius: 24,
          });
          this.pendingTpA = null;
        }
        break;
      case 'exit':
        this.draft.exitPos = { x: x - 27, y: y - 35, width: 54, height: 70 };
        break;
      case 'echogate':
        this.draft.echoGatePos = { x: x - 35, y: y - 35, width: 70, height: 70 };
        break;
    }
  }

  private onPointerMove(p: Phaser.Input.Pointer): void {
    if (!this.drag) return;
    const x = this.clampArena(p.worldX, ARENA.x, ARENA.x + ARENA.w);
    const y = this.clampArena(p.worldY, ARENA.y, ARENA.y + ARENA.h);
    const d = this.drag;

    if (d.kind === 'rect' || d.kind === 'laser') {
      d.x1 = x;
      d.y1 = y;
      return;
    }

    if (d.kind === 'move') {
      const nx = x - d.grabDX;
      const ny = y - d.grabDY;
      this.moveObject(d, nx, ny);
    }
  }

  private onPointerUp(_p: Phaser.Input.Pointer): void {
    const d = this.drag;
    this.drag = null;
    this.moveSnapshot = null;
    if (!d) return;

    if (d.kind === 'rect') {
      const rx = Math.min(d.x0, d.x1);
      const ry = Math.min(d.y0, d.y1);
      const rw = Math.abs(d.x1 - d.x0);
      const rh = Math.abs(d.y1 - d.y0);
      if (rw >= 12 && rh >= 8) {
        this.counters.w += 1;
        const rect = { x: rx, y: ry, width: rw, height: rh };
        if (d.tool === 'wall') {
          this.draft.walls.push({ ...rect });
        } else {
          this.draft.water.push({ id: `w${this.counters.w}`, ...rect });
        }
      }
      return;
    }

    if (d.kind === 'laser') {
      const dx = d.x1 - d.x0;
      const dy = d.y1 - d.y0;
      if (Math.hypot(dx, dy) >= 30) {
        this.draft.lasers.push({
          x1: d.x0,
          y1: d.y0,
          x2: d.x1,
          y2: d.y1,
          cycleSec: 3.4,
          activeRatio: 0.45,
        });
      }
    }
  }

  // ---------- Hit testing & moving ----------

  private hitTest(
    x: number,
    y: number
  ): {
    objKind: 'switch' | 'wall' | 'water' | 'orb' | 'bot' | 'laser' | 'teleporter' | 'exit' | 'echogate';
    index: number;
    part: 'body' | 'a' | 'b' | 'p1' | 'p2';
    px: number;
    py: number;
  } | null {
    const d = this.draft;

    // Teleporter endpoints first (smallest targets).
    for (let i = d.teleporters.length - 1; i >= 0; i -= 1) {
      const t = d.teleporters[i]!;
      if ((x - t.ax) ** 2 + (y - t.ay) ** 2 <= 30 ** 2) return { objKind: 'teleporter', index: i, part: 'a', px: t.ax, py: t.ay };
      if ((x - t.bx) ** 2 + (y - t.by) ** 2 <= 30 ** 2) return { objKind: 'teleporter', index: i, part: 'b', px: t.bx, py: t.by };
    }
    for (let i = d.lasers.length - 1; i >= 0; i -= 1) {
      const l = d.lasers[i]!;
      if ((x - l.x1) ** 2 + (y - l.y1) ** 2 <= 26 ** 2) return { objKind: 'laser', index: i, part: 'p1', px: l.x1, py: l.y1 };
      if ((x - l.x2) ** 2 + (y - l.y2) ** 2 <= 26 ** 2) return { objKind: 'laser', index: i, part: 'p2', px: l.x2, py: l.y2 };
    }

    // Echo gate / exit rects.
    if (d.echoGatePos && this.pointInRect(x, y, d.echoGatePos)) {
      return { objKind: 'echogate', index: 0, part: 'body', px: d.echoGatePos.x + d.echoGatePos.width / 2, py: d.echoGatePos.y + d.echoGatePos.height / 2 };
    }
    if (this.pointInRect(x, y, d.exitPos)) {
      return { objKind: 'exit', index: 0, part: 'body', px: d.exitPos.x + d.exitPos.width / 2, py: d.exitPos.y + d.exitPos.height / 2 };
    }

    // Small objects.
    for (let i = d.switches.length - 1; i >= 0; i -= 1) {
      const s = d.switches[i]!;
      if ((x - s.x) ** 2 + (y - s.y) ** 2 <= (s.radius + 8) ** 2) return { objKind: 'switch', index: i, part: 'body', px: s.x, py: s.y };
    }
    for (let i = d.orbs.length - 1; i >= 0; i -= 1) {
      const o = d.orbs[i]!;
      if ((x - o.x) ** 2 + (y - o.y) ** 2 <= (o.radius + 8) ** 2) return { objKind: 'orb', index: i, part: 'body', px: o.x, py: o.y };
    }
    for (let i = d.bots.length - 1; i >= 0; i -= 1) {
      const b = d.bots[i]!;
      if ((x - b.x) ** 2 + (y - b.y) ** 2 <= (b.radius + 8) ** 2) return { objKind: 'bot', index: i, part: 'body', px: b.x, py: b.y };
    }

    // Rectangles.
    for (let i = d.walls.length - 1; i >= 0; i -= 1) {
      const w = d.walls[i]!;
      if (this.pointInRect(x, y, w)) return { objKind: 'wall', index: i, part: 'body', px: w.x + w.width / 2, py: w.y + w.height / 2 };
    }
    for (let i = d.water.length - 1; i >= 0; i -= 1) {
      const w = d.water[i]!;
      if (this.pointInRect(x, y, w)) return { objKind: 'water', index: i, part: 'body', px: w.x + w.width / 2, py: w.y + w.height / 2 };
    }
    for (let i = d.teleporters.length - 1; i >= 0; i -= 1) {
      const t = d.teleporters[i]!;
      if ((x - t.ax) ** 2 + (y - t.ay) ** 2 <= 44 ** 2 || (x - t.bx) ** 2 + (y - t.by) ** 2 <= 44 ** 2) {
        return { objKind: 'teleporter', index: i, part: 'body', px: (t.ax + t.bx) / 2, py: (t.ay + t.by) / 2 };
      }
    }
    for (let i = d.lasers.length - 1; i >= 0; i -= 1) {
      const l = d.lasers[i]!;
      if (this.pointToSegment(x, y, l.x1, l.y1, l.x2, l.y2) <= 14) {
        return { objKind: 'laser', index: i, part: 'body', px: (l.x1 + l.x2) / 2, py: (l.y1 + l.y2) / 2 };
      }
    }

    return null;
  }

  private pointInRect(x: number, y: number, r: Rect): boolean {
    return x >= r.x && x <= r.x + r.width && y >= r.y && y <= r.y + r.height;
  }

  private pointToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  private eraseHit(hit: NonNullable<ReturnType<LevelEditorScene['hitTest']>>): void {
    const d = this.draft;
    switch (hit.objKind) {
      case 'switch': d.switches.splice(hit.index, 1); break;
      case 'wall': d.walls.splice(hit.index, 1); break;
      case 'water': d.water.splice(hit.index, 1); break;
      case 'orb': d.orbs.splice(hit.index, 1); break;
      case 'bot': d.bots.splice(hit.index, 1); break;
      case 'laser': d.lasers.splice(hit.index, 1); break;
      case 'teleporter': d.teleporters.splice(hit.index, 1); break;
      case 'exit': d.exitPos = { x: 690, y: 245, width: 54, height: 70 }; break;
      case 'echogate': d.echoGatePos = null; break;
    }
    sfx.laserZap();
  }

  private moveObject(
    d: Extract<DragState, { kind: 'move' }>,
    nx: number,
    ny: number
  ): void {
    const draft = this.draft;
    const clampPt = (x: number, y: number) => ({
      x: this.clampArena(x, ARENA.x, ARENA.x + ARENA.w),
      y: this.clampArena(y, ARENA.y, ARENA.y + ARENA.h),
    });

    const snap = this.moveSnapshot ?? this.draft;

    if (d.part === 'body') {
      const dx = nx - d.origX;
      const dy = ny - d.origY;
      const movePt = (x: number, y: number) => clampPt(x + dx, y + dy);
      const moveRect = (r: Rect) => {
        const p = movePt(r.x + r.width / 2, r.y + r.height / 2);
        return {
          x: this.clampArena(p.x - r.width / 2, ARENA.x, ARENA.x + ARENA.w - r.width),
          y: this.clampArena(p.y - r.height / 2, ARENA.y, ARENA.y + ARENA.h - r.height),
          width: r.width,
          height: r.height,
        };
      };
      switch (d.objKind) {
        case 'switch': {
          const o = snap.switches[d.index]!;
          const p = movePt(o.x, o.y);
          draft.switches[d.index]!.x = p.x;
          draft.switches[d.index]!.y = p.y;
          break;
        }
        case 'orb': {
          const o = snap.orbs[d.index]!;
          const p = movePt(o.x, o.y);
          draft.orbs[d.index]!.x = p.x;
          draft.orbs[d.index]!.y = p.y;
          break;
        }
        case 'bot': {
          const o = snap.bots[d.index]!;
          const p = movePt(o.x, o.y);
          draft.bots[d.index]!.x = p.x;
          draft.bots[d.index]!.y = p.y;
          break;
        }
        case 'wall':
          draft.walls[d.index] = moveRect(snap.walls[d.index]!);
          break;
        case 'water': {
          const o = snap.water[d.index]!;
          draft.water[d.index] = { ...moveRect(o), id: o.id };
          break;
        }
        case 'exit':
          draft.exitPos = moveRect(snap.exitPos);
          break;
        case 'echogate':
          if (snap.echoGatePos) draft.echoGatePos = moveRect(snap.echoGatePos);
          break;
        case 'laser': {
          const o = snap.lasers[d.index]!;
          draft.lasers[d.index] = {
            ...o,
            x1: this.clampArena(o.x1 + dx, ARENA.x, ARENA.x + ARENA.w),
            y1: this.clampArena(o.y1 + dy, ARENA.y, ARENA.y + ARENA.h),
            x2: this.clampArena(o.x2 + dx, ARENA.x, ARENA.x + ARENA.w),
            y2: this.clampArena(o.y2 + dy, ARENA.y, ARENA.y + ARENA.h),
          };
          break;
        }
        case 'teleporter': {
          const o = snap.teleporters[d.index]!;
          draft.teleporters[d.index] = {
            ...o,
            ax: this.clampArena(o.ax + dx, ARENA.x, ARENA.x + ARENA.w),
            ay: this.clampArena(o.ay + dy, ARENA.y, ARENA.y + ARENA.h),
            bx: this.clampArena(o.bx + dx, ARENA.x, ARENA.x + ARENA.w),
            by: this.clampArena(o.by + dy, ARENA.y, ARENA.y + ARENA.h),
          };
          break;
        }
      }
      return;
    }

    // Endpoint dragging.
    const p = clampPt(nx, ny);
    if (d.objKind === 'teleporter') {
      const o = draft.teleporters[d.index]!;
      if (d.part === 'a') { o.ax = p.x; o.ay = p.y; }
      else { o.bx = p.x; o.by = p.y; }
    } else if (d.objKind === 'laser') {
      const o = draft.lasers[d.index]!;
      if (d.part === 'p1') { o.x1 = p.x; o.y1 = p.y; }
      else { o.x2 = p.x; o.y2 = p.y; }
    }
  }

  // ---------- Rendering ----------

  override update(): void {
    this.render();
  }

  private render(): void {
    const g = this.canvasG;
    g.clear();
    const d = this.draft;

    // Arena background + border.
    g.fillStyle(COLOR.card, 1);
    g.fillRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);
    g.lineStyle(2.5, COLOR.inkNum, 0.85);
    g.strokeRect(ARENA.x, ARENA.y, ARENA.w, ARENA.h);

    // Faint grid for placement reference.
    g.lineStyle(1, 0xd8cfb8, 0.5);
    for (let x = ARENA.x + 40; x < ARENA.x + ARENA.w; x += 40) {
      g.lineBetween(x, ARENA.y, x, ARENA.y + ARENA.h);
    }
    for (let y = ARENA.y + 40; y < ARENA.y + ARENA.h; y += 40) {
      g.lineBetween(ARENA.x, y, ARENA.x + ARENA.w, y);
    }

    // Spawn marker (fixed).
    g.fillStyle(0xc87d20, 0.9);
    g.fillCircle(110, 440, 10);
    g.lineStyle(2, COLOR.inkNum, 0.9);
    g.strokeCircle(110, 440, 10);
    g.fillStyle(COLOR.inkNum, 1);
    g.fillCircle(110, 440, 3);

    // Walls.
    for (const w of d.walls) {
      g.fillStyle(COLOR.wall, 0.9);
      g.fillRect(w.x, w.y, w.width, w.height);
      g.fillStyle(0xc87d20, 0.25);
      g.fillRect(w.x, w.y, w.width, Math.min(4, w.height));
    }

    // Water.
    for (const w of d.water) {
      g.fillStyle(0x1c4f86, 0.9);
      g.fillRect(w.x, w.y, w.width, w.height);
      g.fillStyle(0x2f6fb0, 0.85);
      g.fillRect(w.x + 3, w.y + 3, w.width - 6, w.height - 6);
      g.lineStyle(1.5, COLOR.waterSoft, 0.6);
      for (let x = w.x + 10; x < w.x + w.width - 10; x += 22) {
        g.lineBetween(x, w.y + 8, x + 10, w.y + 8);
      }
    }

    // Teleporters.
    for (const t of d.teleporters) {
      g.lineStyle(2, COLOR.teleport, 0.5);
      g.lineBetween(t.ax, t.ay, t.bx, t.by);
      for (const pad of [
        { x: t.ax, y: t.ay },
        { x: t.bx, y: t.by },
      ]) {
        g.lineStyle(3, COLOR.teleport, 0.9);
        g.strokeCircle(pad.x, pad.y, t.radius);
        g.lineStyle(1.5, 0xc4b5fd, 0.9);
        g.strokeCircle(pad.x, pad.y, t.radius - 6);
      }
    }

    // Lasers.
    for (const l of d.lasers) {
      g.lineStyle(4, COLOR.laser, 0.9);
      g.lineBetween(l.x1, l.y1, l.x2, l.y2);
      g.fillStyle(COLOR.laser, 1);
      g.fillCircle(l.x1, l.y1, 5);
      g.fillCircle(l.x2, l.y2, 5);
    }

    // Switches.
    for (const s of d.switches) {
      g.fillStyle(0xc87d20, 0.7);
      g.fillCircle(s.x, s.y, s.radius);
      g.lineStyle(2.5, COLOR.inkNum, 0.9);
      g.strokeCircle(s.x, s.y, s.radius);
      g.fillStyle(COLOR.inkNum, 1);
      g.fillCircle(s.x, s.y, 4);
    }

    // Orbs.
    for (const o of d.orbs) {
      g.fillStyle(COLOR.orb, 0.85);
      g.fillCircle(o.x, o.y, o.radius);
      g.lineStyle(2, COLOR.inkNum, 0.9);
      g.strokeCircle(o.x, o.y, o.radius);
      g.fillStyle(0xffffff, 0.85);
      g.fillCircle(o.x - 3, o.y - 3, 3);
    }

    // Bots.
    for (const b of d.bots) {
      g.fillStyle(COLOR.bot, 0.95);
      g.fillCircle(b.x, b.y, b.radius);
      g.lineStyle(2, COLOR.inkNum, 0.9);
      g.strokeCircle(b.x, b.y, b.radius);
      // Direction tick.
      g.lineStyle(2, 0xffffff, 0.9);
      g.lineBetween(b.x, b.y, b.x + b.dirX * (b.radius + 8), b.y + b.dirY * (b.radius + 8));
    }

    // Exit gate.
    g.fillStyle(COLOR.active, 0.22);
    g.fillRect(d.exitPos.x, d.exitPos.y, d.exitPos.width, d.exitPos.height);
    g.lineStyle(2.5, COLOR.active, 0.95);
    g.strokeRect(d.exitPos.x, d.exitPos.y, d.exitPos.width, d.exitPos.height);

    // Echo gate.
    if (d.echoGatePos) {
      g.fillStyle(0x2b6cb0, 0.18);
      g.fillRect(d.echoGatePos.x, d.echoGatePos.y, d.echoGatePos.width, d.echoGatePos.height);
      g.lineStyle(2.5, 0x2b6cb0, 0.95);
      g.strokeRect(d.echoGatePos.x, d.echoGatePos.y, d.echoGatePos.width, d.echoGatePos.height);
      g.lineStyle(1.5, 0x2b6cb0, 0.5);
      g.strokeRect(d.echoGatePos.x + 6, d.echoGatePos.y + 6, d.echoGatePos.width - 12, d.echoGatePos.height - 12);
    }

    // Pending teleporter A marker.
    if (this.pendingTpA) {
      g.lineStyle(3, COLOR.teleport, 0.9);
      g.strokeCircle(this.pendingTpA.x, this.pendingTpA.y, 24);
      g.fillStyle(COLOR.teleport, 0.5);
      g.fillCircle(this.pendingTpA.x, this.pendingTpA.y, 6);
    }

    // Drag previews — uses the same coordinates stored during pointermove,
    // so the ghost shape always matches what will be placed on release.
    if (this.drag?.kind === 'rect') {
      const rx = Math.min(this.drag.x0, this.drag.x1);
      const ry = Math.min(this.drag.y0, this.drag.y1);
      const rw = Math.abs(this.drag.x1 - this.drag.x0);
      const rh = Math.abs(this.drag.y1 - this.drag.y0);
      g.lineStyle(2, this.drag.tool === 'wall' ? COLOR.wall : COLOR.water, 0.8);
      g.strokeRect(rx, ry, rw, rh);
      g.fillStyle(this.drag.tool === 'wall' ? COLOR.wall : COLOR.water, 0.25);
      g.fillRect(rx, ry, rw, rh);
    } else if (this.drag?.kind === 'laser') {
      g.lineStyle(3, COLOR.laser, 0.7);
      g.lineBetween(this.drag.x0, this.drag.y0, this.drag.x1, this.drag.y1);
    }
  }
}
