// src/client/scenes/EchoSliceScene.ts
import Phaser from 'phaser';
import {
  computeChamberScore,
  computeChamberTimeBonus,
  computeRunScore,
  dateKeyToSeed,
  getDailyChamber,
  getDailyRoomsAndModifiers,
  getRoomsParTotal,
  getUtcDateKey,
} from '../../shared/dailySeed';
import {
  DEFAULT_ROOMS,
  type BotDef,
  type DailyStatsResponse,
  type InputSample,
  MODIFIER_POOL,
  type ModifierDef,
  type ModifierId,
  type RecordedEcho,
  type RoomConfig,
} from '../../shared/echoTypes';
import { TUTORIAL_LESSONS, type DemoWaypoint } from '../../shared/tutorial';
import { sfx } from '../audio/synthSfx';
import { bgMusic } from '../audio/bgMusic';
import { DEFAULT_SETTINGS, loadSettings, type GameMode, type GameSettings } from '../settings';
import { fitCamera } from './scaleHelper';

const PALETTE = {
  paper: 0xf4efe6,
  card: 0xfbf8f2,
  grid: 0xe3dac9,
  ink: 0x1e242b,
  brass: 0xc87d20,
  brassSoft: 0xf0c987,
  echoInk: 0x2b6cb0,
  echoSoft: 0x90cdf4,
  gateLocked: 0xb83227,
  gateOpen: 0x2f855a,
  laser: 0xd64545,
  teleport: 0x7c3aed,
  teleportSoft: 0xc4b5fd,
  orb: 0xdd8f16,
  orbSoft: 0xf6d488,
  water: 0x2f6fb0,
  waterDeep: 0x1c4f86,
  waterSoft: 0x9ecdf1,
  bot: 0x6b6f7d,
  botSoft: 0xb9bccb,
};

export class EchoSliceScene extends Phaser.Scene {
  private mode: GameMode = 'adventure';
  private customRoom: RoomConfig | null = null;
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private dailyDateKey = getUtcDateKey();
  private dailySeed = 0;
  private dailyStats: DailyStatsResponse | null = null;
  private rooms: RoomConfig[] = DEFAULT_ROOMS;
  private modifierPool: ModifierDef[] = MODIFIER_POOL;
  private roomIndex = 0;
  private activeModifiers: Set<ModifierId> = new Set();
  private loopsPerRoom: number[] = [];
  private timePerRoom: number[] = [];
  private roomTimeUsed = 0;

  private player!: Phaser.GameObjects.Arc;
  private playerShadow!: Phaser.GameObjects.Ellipse;
  private worldGraphics!: Phaser.GameObjects.Graphics;
  private dynamicGraphics!: Phaser.GameObjects.Graphics;
  private echoGraphics!: Phaser.GameObjects.Graphics;
  private moodGraphics!: Phaser.GameObjects.Graphics;

  private echoTrails: Map<number, { x: number; y: number; life: number }[]> = new Map();
  private rewindTimer = 0;

  private hudText!: Phaser.GameObjects.Text;
  private subHudText!: Phaser.GameObjects.Text;
  private switchLabels: Phaser.GameObjects.Text[] = [];
  private teleporterLabels: Phaser.GameObjects.Text[] = [];
  private echoBadges: Phaser.GameObjects.Text[] = [];
  private overlayContainer: Phaser.GameObjects.Container | undefined = undefined;

  private cursors?: Phaser.Types.Input.Keyboard.CursorKeys;
  private wasd?: {
    up: Phaser.Input.Keyboard.Key;
    down: Phaser.Input.Keyboard.Key;
    left: Phaser.Input.Keyboard.Key;
    right: Phaser.Input.Keyboard.Key;
  };

  private loopIndex = 1;
  private loopElapsed = 0;
  private currentSamples: InputSample[] = [];
  private echoes: RecordedEcho[] = [];
  private sampleAccumulator = 0;

  private switchTimers: Map<string, number> = new Map();
  private switchWasActive: Map<string, boolean> = new Map();
  private collectedOrbs: Set<string> = new Set();
  private sequenceProgress = 0;
  private sequenceComplete = false;

  private dashCooldown = 0;
  private dashActiveTimer = 0;
  private dashDir = { x: 1, y: 0 };
  private swapUsedThisLoop = false;
  private stunTimer = 0;

  private ghostUsedThisLoop = false;
  private ghostActiveTimer = 0;

  private teleportCooldown = 0;
  private teleportWasOn: Set<string> = new Set();

  private state: 'PLAYING' | 'DRAFT' | 'SUMMARY' | 'PAUSED' | 'GAME_OVER' | 'INTRO' = 'PLAYING';
  private demoActive = false;
  private demoWaypoints: DemoWaypoint[][] = [];
  private demoLoopIdx = 0;
  private demoWpIdx = 0;

  private settingsBtn!: Phaser.GameObjects.Text;
  private tutorialSkipBtn: Phaser.GameObjects.Text | undefined = undefined;
  private pauseOverlay: Phaser.GameObjects.Container | undefined = undefined;
  private gameOverOverlay: Phaser.GameObjects.Container | undefined = undefined;

  private audioUnlocked = false;

  private touchEnabled = false;
  private touchDir = { up: false, down: false, left: false, right: false };
  private touchButtons: Phaser.GameObjects.Text[] = [];

  constructor() {
    super('EchoSliceScene');
  }

  init(data?: { mode?: GameMode; customRoom?: RoomConfig }): void {
    this.mode = data?.mode ?? 'adventure';
    this.customRoom = data?.customRoom ?? null;
    this.settings = loadSettings();
    this.roomIndex = 0;
    this.activeModifiers = new Set<ModifierId>();
    this.loopsPerRoom = [];
    this.timePerRoom = [];
    this.roomTimeUsed = 0;
    this.loopIndex = 1;
    this.loopElapsed = 0;
    this.currentSamples = [];
    this.echoes = [];
    this.sampleAccumulator = 0;
    this.state = 'PLAYING';
    this.demoActive = false;
    this.demoWaypoints = [];
    this.demoLoopIdx = 0;
    this.demoWpIdx = 0;
    this.overlayContainer = undefined;
    this.pauseOverlay = undefined;
    this.gameOverOverlay = undefined;
    this.tutorialSkipBtn = undefined;
    this.touchEnabled = false;
    this.touchDir = { up: false, down: false, left: false, right: false };
    this.touchButtons = [];
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(PALETTE.paper);

    this.worldGraphics = this.add.graphics();
    this.moodGraphics = this.add.graphics();
    this.dynamicGraphics = this.add.graphics();
    this.echoGraphics = this.add.graphics();

    this.playerShadow = this.add.ellipse(0, 0, 26, 12, PALETTE.ink, 0.16);
    this.player = this.add.circle(0, 0, 14, PALETTE.brass);
    this.player.setStrokeStyle(2.5, PALETTE.ink, 1);
    this.player.setAlpha(0); // drawn with detail in renderDynamicWorld

    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.wasd = {
        up: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W),
        down: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S),
        left: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A),
        right: this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D),
      };

      this.input.keyboard.on('keydown-R', () => {
        if (this.state === 'PLAYING' && !this.demoActive) {
          this.endLoop();
        }
      });

      this.input.keyboard.on('keydown-SPACE', () => {
        if (this.state === 'PLAYING') {
          this.tryDash();
        }
      });

      this.input.keyboard.on('keydown-E', () => {
        if (this.state === 'PLAYING') {
          this.tryPhaseSwap();
        }
      });

      this.input.keyboard.on('keydown-G', () => {
        if (this.state === 'PLAYING') {
          this.tryGhostStep();
        }
      });

      this.input.keyboard.on('keydown-M', () => {
        sfx.muted = !sfx.muted;
        bgMusic.setMuted(sfx.muted);
      });

      this.input.keyboard.on('keydown-P', () => this.togglePause());
      this.input.keyboard.on('keydown-ESC', () => this.togglePause());
    }

    const unlockAudio = () => {
      if (!this.audioUnlocked) {
        this.audioUnlocked = true;
        sfx.unlock();
        bgMusic.unlock();
      }
    };
    this.input.on('pointerdown', unlockAudio);
    this.input.keyboard?.on('keydown', unlockAudio);

    this.hudText = this.add.text(18, 12, '', {
      fontFamily: 'monospace',
      fontSize: '13px',
      color: '#1e242b',
      fontStyle: 'bold',
    });

    this.subHudText = this.add.text(18, 32, '', {
      fontFamily: 'monospace',
      fontSize: '11px',
      color: '#4a5568',
    });

    this.settingsBtn = this.add
      .text(770, 16, '⚙', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#1e242b',
      })
      .setOrigin(1, 0)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => this.settingsBtn.setColor('#c87d20'))
      .on('pointerout', () => this.settingsBtn.setColor('#1e242b'))
      .on('pointerdown', () => this.togglePause());

    if (this.mode === 'tutorial') {
      this.tutorialSkipBtn = this.add
        .text(770, 46, '[ SKIP ▶ ]', {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#1e242b',
          backgroundColor: '#f0c987',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(1, 0)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.tutorialSkipBtn?.setColor('#c87d20'))
        .on('pointerout', () => this.tutorialSkipBtn?.setColor('#1e242b'))
        .on('pointerdown', () => this.tutorialSkip());
    }

    this.applySettings();
    this.loadDailyConfigAndStats();
    this.loadRoom(0);
  }

  private applySettings(): void {
    sfx.volume = this.settings.volume;
    sfx.muted = !this.settings.sfxEnabled;
    bgMusic.setMuted(!this.settings.sfxEnabled);
    bgMusic.setVolume(this.settings.musicVolume);
    this.touchEnabled = this.settings.scheme === 'touch';
    this.refreshTouchControls();
  }

  private loadDailyConfigAndStats(): void {
    this.dailyDateKey = getUtcDateKey();

    if (this.mode === 'tutorial') {
      this.rooms = TUTORIAL_LESSONS.map((lesson) => lesson.room);
      this.modifierPool = [];
      this.dailyStats = null;
      return;
    }

    if (this.mode === 'custom' && this.customRoom) {
      this.rooms = [this.customRoom];
      this.modifierPool = [];
      this.dailyStats = null;
      return;
    }

    if (this.mode === 'daily') {
      this.rooms = [getDailyChamber(this.dailyDateKey)];
      this.modifierPool = [];
      this.dailySeed = dateKeyToSeed(this.dailyDateKey);
    } else {
      const daily = getDailyRoomsAndModifiers(this.dailyDateKey);
      this.dailySeed = daily.seed;
      this.rooms = daily.rooms;
      this.modifierPool = daily.modifiers;
    }

    const fallbackPar = getRoomsParTotal(this.rooms);
    this.dailyStats = {
      dateKey: this.dailyDateKey,
      seed: this.dailySeed,
      totalPar: fallbackPar,
      playerBestLoops: null,
      playerRunsToday: 0,
      playerBestScore: null,
      communityClears: 0,
      communityAvgLoops: null,
      communityAvgScore: null,
      communityTopScores: [],
      source: 'local-fallback',
    };

    void (async () => {
      try {
        const res = await fetch(`/api/daily?mode=${this.mode}`);
        if (!res.ok) return;
        const data = (await res.json()) as DailyStatsResponse;
        if (data && data.dateKey) {
          this.dailyStats = data;
          if (this.state === 'PLAYING') {
            this.updateHud(false);
          }
        }
      } catch {
        // Keep local fallback cleanly if server is unreachable
      }
    })();
  }

  private get currentRoom(): RoomConfig {
    return this.rooms[this.roomIndex] ?? this.rooms[0]!;
  }

  private get effectiveLoopDuration(): number {
    let duration = this.currentRoom.loopDurationSec;
    if (this.activeModifiers.has('overclock')) duration = Math.max(6, duration - 2);
    if (this.activeModifiers.has('time_dilator')) duration += 2;
    return duration;
  }

  private hex(color: number): string {
    return '#' + color.toString(16).padStart(6, '0');
  }

  private loadRoom(index: number, opts?: { skipIntro?: boolean }): void {
    this.roomIndex = Math.max(0, Math.min(index, this.rooms.length - 1));
    this.state = 'PLAYING';
    this.demoActive = false;
    this.demoWaypoints = [];
    this.demoLoopIdx = 0;
    this.demoWpIdx = 0;
    this.loopIndex = 1;
    this.loopElapsed = 0;
    this.currentSamples = [];
    this.echoes = [];
    this.sampleAccumulator = 0;
    this.switchTimers.clear();
    this.switchWasActive.clear();
    this.collectedOrbs.clear();
    this.sequenceProgress = 0;
    this.sequenceComplete = false;
    this.teleportCooldown = 0;
    this.teleportWasOn.clear();
    this.ghostUsedThisLoop = false;
    this.ghostActiveTimer = 0;
    this.roomTimeUsed = 0;
    this.echoTrails.clear();
    this.rewindTimer = 0;

    if (this.overlayContainer) {
      this.overlayContainer.destroy();
      this.overlayContainer = undefined;
    }

    this.switchLabels.forEach((lbl) => lbl.destroy());
    this.switchLabels = [];
    this.teleporterLabels.forEach((lbl) => lbl.destroy());
    this.teleporterLabels = [];
    this.syncEchoBadges(0);

    this.cameras.main.setBackgroundColor(PALETTE.paper);
    this.hudText.setColor(this.hex(PALETTE.ink));
    this.subHudText.setColor(this.hex(PALETTE.brass));
    this.settingsBtn.setColor(this.hex(PALETTE.ink));
    this.tutorialSkipBtn?.setColor(this.hex(PALETTE.ink));
    this.playerShadow.setFillStyle(PALETTE.ink, 0.16);

    for (const sw of this.currentRoom.switches) {
      const label = this.add
        .text(sw.x, sw.y + sw.radius + 7, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: this.hex(PALETTE.ink),
          fontStyle: 'bold',
        })
        .setOrigin(0.5, 0);
      this.switchLabels.push(label);
    }

    for (const tp of this.currentRoom.teleporters) {
      const labelA = this.add
        .text(tp.ax, tp.ay, 'TP', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: this.hex(PALETTE.teleport),
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      const labelB = this.add
        .text(tp.bx, tp.by, 'TP', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: this.hex(PALETTE.teleport),
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      this.teleporterLabels.push(labelA, labelB);
    }

    this.drawStaticRoom();
    this.resetPlayerToSpawn();

    if (this.mode === 'tutorial' && !opts?.skipIntro) {
      this.openLessonIntro();
    }
  }

  override update(_time: number, rawDelta: number): void {
    if (this.state !== 'PLAYING') return;

    const dt = Math.min(rawDelta, 50) / 1000;
    this.loopElapsed += dt;
    this.dashCooldown = Math.max(0, this.dashCooldown - dt);
    this.dashActiveTimer = Math.max(0, this.dashActiveTimer - dt);
    this.ghostActiveTimer = Math.max(0, this.ghostActiveTimer - dt);
    this.stunTimer = Math.max(0, this.stunTimer - dt);
    this.rewindTimer = Math.max(0, this.rewindTimer - dt);

    if (this.loopElapsed >= this.effectiveLoopDuration) {
      this.endLoop();
      return;
    }

    this.movePlayer(dt);
    this.updateTeleporters(dt);
    this.recordSample(dt);

    const echoPositions = this.computeEchoPositions(this.loopElapsed);
    this.checkLaserHazards();
    this.checkBotHazards(this.loopElapsed);
    const switchesSatisfied = this.updateSwitches(dt, echoPositions);
    this.collectOrbs();
    const orbsSatisfied = this.collectedOrbs.size >= this.currentRoom.orbs.length;

    let gateOpen: boolean;
    const echoGate = this.currentRoom.echoGatePos;
    if (this.currentRoom.winCondition === 'echoGate' && echoGate) {
      gateOpen = echoPositions.some((ep) => this.rectContains(echoGate, ep.x, ep.y));
    } else {
      gateOpen = switchesSatisfied && orbsSatisfied;
    }

    this.renderDynamicWorld(gateOpen);
    this.renderEchoes(echoPositions);
    this.renderMood();
    this.checkExit(gateOpen);
    this.updateHud(gateOpen);
  }

  private rectContains(
    rect: { x: number; y: number; width: number; height: number },
    px: number,
    py: number
  ): boolean {
    return px >= rect.x && px <= rect.x + rect.width && py >= rect.y && py <= rect.y + rect.height;
  }

  private tryDash(): void {
    if (!this.activeModifiers.has('chrono_dash')) return;
    if (this.dashCooldown > 0 || this.stunTimer > 0) return;
    this.dashCooldown = 2.5;
    this.dashActiveTimer = 0.18;
    sfx.dash();
  }

  private tryPhaseSwap(): void {
    if (!this.activeModifiers.has('phase_swap')) return;
    if (this.swapUsedThisLoop || this.echoes.length === 0) return;

    const echoPositions = this.computeEchoPositions(this.loopElapsed);
    const latest = echoPositions[echoPositions.length - 1];
    if (!latest) return;

    this.swapUsedThisLoop = true;
    this.player.setPosition(latest.x, latest.y);
    this.playerShadow.setPosition(latest.x, latest.y + 12);
    sfx.dash();
    this.cameras.main.flash(110, 144, 205, 244, false);
  }

  private tryGhostStep(): void {
    if (!this.activeModifiers.has('ghost_step')) return;
    if (this.ghostUsedThisLoop || this.stunTimer > 0) return;
    this.ghostUsedThisLoop = true;
    this.ghostActiveTimer = 0.45;
    sfx.dash();
    this.cameras.main.flash(80, 200, 220, 255, false);
  }

  private updateTeleporters(dt: number): void {
    this.teleportCooldown = Math.max(0, this.teleportCooldown - dt);
    const room = this.currentRoom;
    if (room.teleporters.length === 0) return;

    const nowOn = new Set<string>();
    for (const tp of room.teleporters) {
      if ((this.player.x - tp.ax) ** 2 + (this.player.y - tp.ay) ** 2 <= tp.radius ** 2) {
        nowOn.add(`${tp.id}A`);
      }
      if ((this.player.x - tp.bx) ** 2 + (this.player.y - tp.by) ** 2 <= tp.radius ** 2) {
        nowOn.add(`${tp.id}B`);
      }
    }

    if (this.teleportCooldown <= 0) {
      for (const tp of room.teleporters) {
        if (nowOn.has(`${tp.id}A`) && !this.teleportWasOn.has(`${tp.id}A`)) {
          this.warpPlayer(tp.bx, tp.by, `${tp.id}B`);
          return;
        }
        if (nowOn.has(`${tp.id}B`) && !this.teleportWasOn.has(`${tp.id}B`)) {
          this.warpPlayer(tp.ax, tp.ay, `${tp.id}A`);
          return;
        }
      }
    }

    this.teleportWasOn = nowOn;
  }

  private warpPlayer(x: number, y: number, destKey: string): void {
    this.teleportCooldown = 0.4;
    this.player.setPosition(x, y);
    this.playerShadow.setPosition(x, y + 12);
    this.teleportWasOn = new Set([destKey]);
    // A warp jumps the demo player across the room — the waypoint it was
    // steering toward (the pad it just left) is now behind it, so skip it.
    if (this.demoActive) {
      this.demoWpIdx += 1;
    }
    sfx.dash();
    this.cameras.main.flash(90, 124, 58, 237, false);
  }

  private movePlayer(dt: number): void {
    if (this.stunTimer > 0) return;

    const baseSpeed = this.activeModifiers.has('overclock') ? 295 : 230;
    const speed = this.dashActiveTimer > 0 ? 640 : baseSpeed;

    let vx = 0;
    let vy = 0;

    if (this.demoActive) {
      // Autopilot: steer toward the current demo waypoint. Reaching the end of
      // a loop's list idles in place until the loop timer resets.
      const wp = this.demoWaypoints[this.demoLoopIdx]?.[this.demoWpIdx];
      if (wp) {
        const dx = wp[0] - this.player.x;
        const dy = wp[1] - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= 20) {
          this.demoWpIdx += 1;
        } else {
          vx = dx / dist;
          vy = dy / dist;
        }
      }
    } else {
      const useWasd = this.settings.scheme === 'wasd';
      const useArrows = this.settings.scheme === 'arrows';
      if ((useArrows && this.cursors?.left.isDown) || (useWasd && this.wasd?.left.isDown) || this.touchDir.left) vx -= 1;
      if ((useArrows && this.cursors?.right.isDown) || (useWasd && this.wasd?.right.isDown) || this.touchDir.right) vx += 1;
      if ((useArrows && this.cursors?.up.isDown) || (useWasd && this.wasd?.up.isDown) || this.touchDir.up) vy -= 1;
      if ((useArrows && this.cursors?.down.isDown) || (useWasd && this.wasd?.down.isDown) || this.touchDir.down) vy += 1;
    }

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      this.dashDir = { x: vx, y: vy };
    } else if (this.dashActiveTimer > 0) {
      vx = this.dashDir.x;
      vy = this.dashDir.y;
    }

    const margin = 26;
    const radius = 14;
    const room = this.currentRoom;

    const tryX = Phaser.Math.Clamp(this.player.x + vx * speed * dt, margin, room.width - margin);
    if (!this.collidesWithWalls(tryX, this.player.y, radius)) {
      this.player.x = tryX;
    }

    const tryY = Phaser.Math.Clamp(this.player.y + vy * speed * dt, 76, room.height - margin);
    if (!this.collidesWithWalls(this.player.x, tryY, radius)) {
      this.player.y = tryY;
    }

    this.playerShadow.setPosition(this.player.x, this.player.y + 12);
  }

  private collidesWithWalls(cx: number, cy: number, radius: number): boolean {
    if (this.ghostActiveTimer > 0) return false;
    for (const w of this.currentRoom.walls) {
      const nearestX = Phaser.Math.Clamp(cx, w.x, w.x + w.width);
      const nearestY = Phaser.Math.Clamp(cy, w.y, w.y + w.height);
      const dx = cx - nearestX;
      const dy = cy - nearestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
    // Water is impassable liquid — the live player can never wade through it.
    for (const water of this.currentRoom.water) {
      const nearestX = Phaser.Math.Clamp(cx, water.x, water.x + water.width);
      const nearestY = Phaser.Math.Clamp(cy, water.y, water.y + water.height);
      const dx = cx - nearestX;
      const dy = cy - nearestY;
      if (dx * dx + dy * dy < radius * radius) {
        return true;
      }
    }
    return false;
  }

  private recordSample(dt: number): void {
    this.sampleAccumulator += dt;
    if (this.sampleAccumulator >= 0.05 || this.currentSamples.length === 0) {
      this.sampleAccumulator = 0;
      const pos = { x: this.player.x, y: this.player.y };
      this.currentSamples.push({ t: this.loopElapsed, x: pos.x, y: pos.y });
    }
  }

  private computeEchoPositions(elapsed: number): { x: number; y: number; id: number }[] {
    const active: { x: number; y: number; id: number }[] = [];
    for (const echo of this.echoes) {
      const firstSample = echo.samples[0];
      if (!firstSample) continue;
      let chosen: InputSample = firstSample;
      for (const sample of echo.samples) {
        if (sample.t <= elapsed) {
          chosen = sample;
        } else {
          break;
        }
      }
      active.push({ x: chosen.x, y: chosen.y, id: echo.id });
    }
    return active;
  }

  private getLaserState(laser: RoomConfig['lasers'][number]): 'ON' | 'WARN' | 'OFF' {
    const phase = (this.loopElapsed + (laser.phaseOffsetSec ?? 0)) % laser.cycleSec;
    const activeEnd = laser.cycleSec * laser.activeRatio;
    if (phase <= activeEnd) return 'ON';
    if (activeEnd - phase < 0 || phase >= laser.cycleSec - 0.55) return 'WARN';
    return 'OFF';
  }

  private checkLaserHazards(): void {
    if (this.demoActive || this.dashActiveTimer > 0 || this.stunTimer > 0) return;

    for (const laser of this.currentRoom.lasers) {
      if (this.getLaserState(laser) !== 'ON') continue;
      const dist = this.pointToSegmentDistance(
        this.player.x,
        this.player.y,
        laser.x1,
        laser.y1,
        laser.x2,
        laser.y2
      );
      if (dist <= 15) {
        this.stunTimer = 0.55;
        this.player.setPosition(this.currentRoom.spawn.x, this.currentRoom.spawn.y);
        this.playerShadow.setPosition(this.currentRoom.spawn.x, this.currentRoom.spawn.y + 12);
        sfx.laserZap();
        this.cameras.main.shake(120, 0.006);
        break;
      }
    }
  }

  private pointToSegmentDistance(
    px: number,
    py: number,
    x1: number,
    y1: number,
    x2: number,
    y2: number
  ): number {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Phaser.Math.Clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
  }

  // Reflects a drifting coordinate inside [lo, hi] like an asteroid bouncing off walls.
  private bounce(pos: number, lo: number, hi: number): number {
    const range = hi - lo;
    if (range <= 0) return lo;
    let p = (pos - lo) % (2 * range);
    if (p < 0) p += 2 * range;
    return p <= range ? lo + p : hi - (p - range);
  }

  // Bot position is a pure function of loop time, so every loop is identical.
  private botPositionsAt(elapsed: number): { bot: BotDef; x: number; y: number }[] {
    const room = this.currentRoom;
    const speed = room.botSpeed ?? 90;
    return room.bots.map((bot) => {
      const r = bot.radius;
      const x = this.bounce(bot.x + bot.dirX * speed * elapsed, 14 + r, room.width - 14 - r);
      const y = this.bounce(bot.y + bot.dirY * speed * elapsed, 66 + r, room.height - 14 - r);
      return { bot, x, y };
    });
  }

  private checkBotHazards(elapsed: number): void {
    if (this.demoActive || this.dashActiveTimer > 0 || this.stunTimer > 0) return;
    for (const { bot, x, y } of this.botPositionsAt(elapsed)) {
      const reach = bot.radius + 12;
      if ((this.player.x - x) ** 2 + (this.player.y - y) ** 2 <= reach * reach) {
        this.stunTimer = 0.7;
        this.player.setPosition(this.currentRoom.spawn.x, this.currentRoom.spawn.y);
        this.playerShadow.setPosition(this.currentRoom.spawn.x, this.currentRoom.spawn.y + 12);
        sfx.laserZap();
        this.cameras.main.shake(140, 0.008);
        break;
      }
    }
  }

  private updateSwitches(dt: number, echoPositions: { x: number; y: number }[]): boolean {
    let allActive = true;
    const echoRadiusBonus = this.activeModifiers.has('echo_amplifier') ? 26 : 0;
    const sequence = this.currentRoom.switchSequence;

    this.currentRoom.switches.forEach((sw, idx) => {
      const hitRadiusSq = (sw.radius + 12) ** 2;
      const echoHitRadiusSq = (sw.radius + 12 + echoRadiusBonus) ** 2;
      const playerOn =
        !sw.echoOnly && (this.player.x - sw.x) ** 2 + (this.player.y - sw.y) ** 2 <= hitRadiusSq;
      const echoOn = echoPositions.some(
        (ep) => (ep.x - sw.x) ** 2 + (ep.y - sw.y) ** 2 <= echoHitRadiusSq
      );

      let timer = Math.max(0, (this.switchTimers.get(sw.id) ?? 0) - dt);

      if (playerOn || echoOn) {
        let hold = sw.holdDurationSec;
        if (echoOn && this.activeModifiers.has('twin_resonance')) {
          hold += 1.5;
        }
        if (playerOn && this.activeModifiers.has('lightfoot')) {
          hold = Math.max(hold, 1.2);
        }
        timer = Math.max(timer, hold);
      }

      this.switchTimers.set(sw.id, timer);
      const isActive = playerOn || echoOn || timer > 0;

      const wasActive = this.switchWasActive.get(sw.id) ?? false;
      if (isActive && !wasActive) {
        sfx.switchOn();
        this.onSwitchActivated(sw.id);
      }
      this.switchWasActive.set(sw.id, isActive);

      const label = this.switchLabels[idx];
      if (label) {
        const step = sequence ? sequence.indexOf(sw.id) + 1 : 0;
        if (timer > 0 && !playerOn && !echoOn) {
          label.setText(`${timer.toFixed(1)}s`);
        } else if (sw.echoOnly) {
          label.setText(echoOn ? 'ECHO HELD' : step > 0 ? `STEP ${step} (ECHO)` : 'ECHO ONLY');
        } else if (sequence) {
          label.setText(isActive ? `STEP ${step} OK` : `STEP ${step}`);
        } else if (sw.holdDurationSec > 0) {
          label.setText(`HOLD ${sw.holdDurationSec}s`);
        } else {
          label.setText(isActive ? 'ACTIVE' : 'PAD');
        }
      }

      if (!isActive) allActive = false;
    });

    return sequence ? this.sequenceComplete : allActive;
  }

  private onSwitchActivated(id: string): void {
    const sequence = this.currentRoom.switchSequence;
    if (!sequence || this.sequenceComplete) return;
    if (id === sequence[this.sequenceProgress]) {
      this.sequenceProgress += 1;
      if (this.sequenceProgress >= sequence.length) {
        this.sequenceComplete = true;
      }
    } else {
      this.sequenceProgress = id === sequence[0] ? 1 : 0;
    }
  }

  private collectOrbs(): void {
    for (const orb of this.currentRoom.orbs) {
      if (this.collectedOrbs.has(orb.id)) continue;
      const reach = orb.radius + 13;
      const byPlayer =
        (this.player.x - orb.x) ** 2 + (this.player.y - orb.y) ** 2 <= reach * reach;
      if (byPlayer) {
        this.collectedOrbs.add(orb.id);
        sfx.orbCollect();
      }
    }
  }

  private checkExit(gateOpen: boolean): void {
    if (!gateOpen) return;
    const { x, y, width, height } = this.currentRoom.exitPos;
    const inside =
      this.player.x >= x &&
      this.player.x <= x + width &&
      this.player.y >= y &&
      this.player.y <= y + height;

    if (!inside) return;

    if (this.demoActive) {
      this.finishDemo();
      return;
    }

    sfx.roomClear();
    this.loopsPerRoom.push(this.loopIndex);
    this.timePerRoom.push(Number((this.roomTimeUsed + this.loopElapsed).toFixed(2)));

    if (this.mode === 'tutorial') {
      this.openLessonCompleteOverlay();
    } else if (this.roomIndex < this.rooms.length - 1) {
      this.openDraftOverlay();
    } else {
      this.openSummaryOverlay();
    }
  }

  private openDraftOverlay(): void {
    const available = this.modifierPool.filter((m) => !this.activeModifiers.has(m.id));
    if (available.length === 0) {
      // Every modifier has been drafted already — skip straight to the next chamber.
      this.loadRoom(this.roomIndex + 1);
      return;
    }

    this.state = 'DRAFT';

    const choices = available.slice(0, 3);

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.68);
    const title = this.add
      .text(400, 74, `CHAMBER ${String(this.roomIndex + 1).padStart(2, '0')} CLEARED IN ${this.loopIndex} LOOP(S)`, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#f4efe6',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const subtitle = this.add
      .text(400, 102, 'SELECT ONE PROTOCOL MODIFIER FOR THE NEXT CHAMBER:', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#f0c987',
      })
      .setOrigin(0.5);

    container.add([backdrop, title, subtitle]);

    choices.forEach((mod: ModifierDef, idx: number) => {
      const cardX = 165 + idx * 235;
      const cardY = 285;
      const cardW = 212;
      const cardH = 260;

      const cardBg = this.add
        .rectangle(cardX, cardY, cardW, cardH, PALETTE.card)
        .setStrokeStyle(2.5, PALETTE.ink)
        .setInteractive({ useHandCursor: true });

      const tag = this.add
        .text(cardX, cardY - 96, mod.tag, {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#2b6cb0',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);

      const name = this.add
        .text(cardX, cardY - 66, mod.name, {
          fontFamily: 'monospace',
          fontSize: '15px',
          color: '#1e242b',
          fontStyle: 'bold',
          align: 'center',
          wordWrap: { width: cardW - 24 },
        })
        .setOrigin(0.5);

      const desc = this.add
        .text(cardX, cardY + 12, mod.description, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: '#2d3748',
          align: 'center',
          wordWrap: { width: cardW - 26 },
        })
        .setOrigin(0.5);

      const pickHint = this.add
        .text(cardX, cardY + 102, '[ CLICK TO DRAFT ]', {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#c87d20',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);

      cardBg.on('pointerover', () => cardBg.setFillStyle(0xf0c987));
      cardBg.on('pointerout', () => cardBg.setFillStyle(PALETTE.card));
      cardBg.on('pointerdown', () => {
        sfx.switchOn();
        this.activeModifiers.add(mod.id);
        this.loadRoom(this.roomIndex + 1);
      });

      container.add([cardBg, tag, name, desc, pickHint]);
    });

    this.overlayContainer = container;
  }

  private formatRecapString(totalLoops: number, totalPar: number, score: number): string {
    const mods = Array.from(this.activeModifiers).map((m) => m.toUpperCase());
    const modLabel = mods.length > 0 ? mods.join(', ') : 'NO MODS';
    const roomBreakdown = this.loopsPerRoom.map((n, i) => `C${i + 1}:${n}`).join(' ');
    return `ECHO-DRAFT #${this.dailyDateKey} | ${totalLoops}/${totalPar} Loops | Score ${score} (${roomBreakdown}) | Mods: ${modLabel}`;
  }

  private formatCommunityLine(stats: DailyStatsResponse | null): string {
    if (this.mode === 'custom') {
      return 'Custom level — no leaderboard';
    }
    if (!stats || stats.source === 'local-fallback') {
      return `Seed #${this.dailySeed} | Daily Ledger: Local Fallback`;
    }
    const avg =
      stats.communityAvgScore !== null ? `${stats.communityAvgScore} avg` : 'no scores yet';
    const best = stats.playerBestScore !== null ? `${stats.playerBestScore}` : '--';
    const top =
      stats.communityTopScores.length > 0
        ? stats.communityTopScores.map((e, i) => `${i + 1}.${e.username} ${e.score}`).join('  ')
        : 'no entries yet';
    return `Clears: ${stats.communityClears} (${avg})  •  Your best: ${best}\nTODAY TOP: ${top}`;
  }

  private openSummaryOverlay(): void {
    this.state = 'SUMMARY';

    const totalLoops = this.loopsPerRoom.reduce((a, b) => a + b, 0);
    const totalPar = this.rooms.reduce((a, r) => a + r.parLoops, 0);
    const score = computeRunScore(this.loopsPerRoom, this.rooms, this.timePerRoom);
    const diff = totalLoops - totalPar;
    const verdict =
      diff <= 0
        ? `LOOP LIMIT MET (${diff === 0 ? 'EXACT' : diff})`
        : `LOOP LIMIT +${diff}`;

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.78);
    const panel = this.add
      .rectangle(400, 255, 640, 434, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const header = this.add
      .text(
        400,
        82,
        `${this.mode === 'daily' ? 'DAILY CLEAR' : this.mode === 'custom' ? 'LEVEL COMPLETE' : 'RUN COMPLETE'} // ECHO-DRAFT #${this.dailyDateKey}`,
        {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: '#1e242b',
          fontStyle: 'bold',
        }
      )
      .setOrigin(0.5);

    const breakdown = this.loopsPerRoom
      .map((loops, i) => {
        const room = this.rooms[i];
        const par = room?.parLoops ?? 2;
        const timeUsed = this.timePerRoom[i];
        const loopPts = computeChamberScore(loops, par);
        const timePts =
          room && typeof timeUsed === 'number'
            ? computeChamberTimeBonus(timeUsed, par, room.loopDurationSec)
            : 0;
        const timeLabel = typeof timeUsed === 'number' ? `${timeUsed.toFixed(1)}s` : '--';
        const name = room ? room.title : `Chamber ${String(i + 1).padStart(2, '0')}`;
        return `${name}:  ${loops} loop(s) / Limit ${par}   ${timeLabel}   +${loopPts} +${timePts}t`;
      })
      .join('\n');

    const buildStatsText = (): string =>
      `${breakdown}\n\nSCORE: ${score}   •   ${totalLoops} LOOPS (${verdict})\n${this.formatCommunityLine(this.dailyStats)}`;

    const statsText = this.add
      .text(400, 232, buildStatsText(), {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#2d3748',
        align: 'center',
        lineSpacing: 3,
      })
      .setOrigin(0.5);

    const recapString = this.formatRecapString(totalLoops, totalPar, score);

    const copyBtn = this.add
      .text(232, 428, this.mode === 'custom' ? '[ EDITOR ]' : '[ COPY ]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#f0c987',
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        if (this.mode === 'custom') {
          this.exitToEditor();
          return;
        }
        void navigator.clipboard?.writeText(recapString);
        copyBtn.setText('[ COPIED! ]');
      });

    const replayBtn = this.add
      .text(400, 428, '[ PLAY AGAIN ]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#fbf8f2',
        backgroundColor: '#1e242b',
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.activeModifiers.clear();
        this.loopsPerRoom = [];
        this.timePerRoom = [];
        this.loadDailyConfigAndStats();
        this.loadRoom(0);
      });

    const menuBtn = this.add
      .text(568, 428, '[ MENU ]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#e3dac9',
        padding: { x: 14, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.exitToMenu();
      });

    container.add([backdrop, panel, header, statsText, copyBtn, replayBtn, menuBtn]);
    this.overlayContainer = container;

    if (this.mode === 'custom') return;

    void (async () => {
      try {
        const res = await fetch('/api/daily/submit', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            dateKey: this.dailyDateKey,
            mode: this.mode === 'daily' ? 'daily' : 'adventure',
            loopsPerRoom: this.loopsPerRoom,
            timePerRoom: this.timePerRoom,
            totalLoops,
            totalPar,
            modifiers: Array.from(this.activeModifiers),
          }),
        });
        if (!res.ok) return;
        const updatedStats = (await res.json()) as DailyStatsResponse;
        this.dailyStats = updatedStats;
        if (this.state === 'SUMMARY' && statsText.active) {
          statsText.setText(buildStatsText());
        }
      } catch {
        // Keep local summary if backend call fails
      }
    })();
  }

  // ---------- Tutorial intro / demo flow ----------

  private openLessonIntro(): void {
    const lesson = TUTORIAL_LESSONS[this.roomIndex];
    if (!lesson) {
      this.state = 'PLAYING';
      return;
    }
    this.state = 'INTRO';

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.78);
    const panel = this.add
      .rectangle(400, 255, 660, 420, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const header = this.add
      .text(400, 92, lesson.title, {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: '#1e242b',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const primer =
      this.roomIndex === 0
        ? '\n\nHOW THIS GAME WORKS:\n• Every chamber runs on a LOOP — when the timer hits 0, everything resets.\n• But your recorded path replays as an ECHO every loop after.\n• Echoes can hold pads while YOU go do something else. Clear the chamber before your loops run out.'
        : '';

    const controls =
      this.settings.scheme === 'wasd'
        ? 'WASD to move • R to end the loop early'
        : this.settings.scheme === 'arrows'
          ? 'Arrow keys to move • R to end the loop early'
          : 'On-screen pad to move • R to end the loop early';

    const body = this.add
      .text(400, 235, `${lesson.goal}${primer}\n\n${controls}`, {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: '#2d3748',
        align: 'center',
        wordWrap: { width: 570 },
        lineSpacing: 4,
      })
      .setOrigin(0.5);

    const hasDemo = !!lesson.demo;

    const primary = this.add
      .text(280, 428, hasDemo ? '[ WATCH DEMO ]' : '[ START ▶ ]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fbf8f2',
        backgroundColor: '#2b6cb0',
        padding: { x: 16, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        if (hasDemo) {
          this.startDemo();
        } else {
          this.playLesson();
        }
      });

    const secondary = this.add
      .text(520, 428, hasDemo ? "[ I'LL PLAY ▶ ]" : '[ SKIP ▶ ]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#e3dac9',
        padding: { x: 16, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.playLesson();
      });

    container.add([backdrop, panel, header, body, primary, secondary]);
    this.overlayContainer = container;
  }

  private playLesson(): void {
    this.overlayContainer?.destroy();
    this.overlayContainer = undefined;
    this.state = 'PLAYING';
  }

  private startDemo(): void {
    const lesson = TUTORIAL_LESSONS[this.roomIndex];
    if (!lesson?.demo) {
      this.playLesson();
      return;
    }
    this.demoActive = true;
    this.demoWaypoints = lesson.demo;
    this.demoLoopIdx = 0;
    this.demoWpIdx = 0;
    this.player.setFillStyle(PALETTE.echoInk);
    this.overlayContainer?.destroy();
    this.overlayContainer = undefined;
    this.state = 'PLAYING';
    sfx.dash();
  }

  private finishDemo(): void {
    this.loadRoom(this.roomIndex, { skipIntro: true });
    this.player.setFillStyle(PALETTE.brass);
    this.openYourTurnModal();
  }

  private openYourTurnModal(): void {
    this.state = 'INTRO';

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.78);
    const panel = this.add
      .rectangle(400, 260, 560, 220, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const header = this.add
      .text(400, 190, 'YOUR TURN', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#1e242b',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const body = this.add
      .text(
        400,
        250,
        'That was one way to solve it — yours may differ.\nClear the chamber to continue.',
        {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#2d3748',
          align: 'center',
        }
      )
      .setOrigin(0.5);

    const playBtn = this.add
      .text(400, 320, '[ PLAY ▶ ]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fbf8f2',
        backgroundColor: '#1e242b',
        padding: { x: 18, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.playLesson();
      });

    container.add([backdrop, panel, header, body, playBtn]);
    this.overlayContainer = container;
  }

  private openLessonCompleteOverlay(): void {
    this.state = 'SUMMARY';
    const isLast = this.roomIndex >= this.rooms.length - 1;

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.78);
    const panel = this.add
      .rectangle(400, 255, 660, 400, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const header = this.add
      .text(400, 96, isLast ? 'TUTORIAL COMPLETE' : 'LESSON CLEARED', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#1e242b',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const next = TUTORIAL_LESSONS[this.roomIndex + 1];
    const bodyText = isLast
      ? 'You have walked through every mechanic the protocol offers.\nYou are ready to draft your own echoes in ADVENTURE and DAILY.'
      : `NEXT:  ${next?.title ?? ''}\n\n${next?.goal ?? ''}`;

    const body = this.add
      .text(400, 240, bodyText, {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#2d3748',
        align: 'center',
        wordWrap: { width: 580 },
        lineSpacing: 4,
      })
      .setOrigin(0.5);

    const primary = this.add
      .text(300, 430, isLast ? '[ BACK TO MENU ]' : '[ NEXT LESSON ▶ ]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fbf8f2',
        backgroundColor: '#1e242b',
        padding: { x: 16, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        if (isLast) {
          this.exitToMenu();
        } else {
          this.loadRoom(this.roomIndex + 1);
        }
      });

    const secondary = this.add
      .text(520, 430, isLast ? '[ REPLAY TUTORIAL ]' : '[ SKIP TO MENU ]', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#e3dac9',
        padding: { x: 16, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        if (isLast) {
          this.loadRoom(0);
        } else {
          this.exitToMenu();
        }
      });

    container.add([backdrop, panel, header, body, primary, secondary]);
    this.overlayContainer = container;
  }

  // Skips the current tutorial lesson (works at any time, even mid-lesson).
  private tutorialSkip(): void {
    if (this.mode !== 'tutorial') return;
    sfx.switchOn();
    this.closeAllOverlays();
    if (this.roomIndex >= this.rooms.length - 1) {
      this.exitToMenu();
    } else {
      this.loadRoom(this.roomIndex + 1);
    }
  }

  private closeAllOverlays(): void {
    this.overlayContainer?.destroy();
    this.overlayContainer = undefined;
    this.pauseOverlay?.destroy();
    this.pauseOverlay = undefined;
    this.gameOverOverlay?.destroy();
    this.gameOverOverlay = undefined;
  }

  private exitToMenu(): void {
    this.scene.start('MainMenu');
  }

  private exitToEditor(): void {
    this.scene.start('LevelEditorScene');
  }

  private endLoop(): void {
    sfx.loopReset();
    // Rewind flourish: a bright blue sweep + camera flash as the loop collapses.
    this.rewindTimer = 0.35;
    this.cameras.main.flash(220, 144, 205, 244, false);
    this.cameras.main.shake(90, 0.004);
    if (this.loopIndex >= this.currentRoom.parLoops) {
      if (this.demoActive) {
        this.finishDemo();
        return;
      }
      this.triggerRoomGameOver();
    } else {
      this.startNextLoop();
    }
  }

  private triggerRoomGameOver(): void {
    this.state = 'GAME_OVER';

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.72);
    const panel = this.add
      .rectangle(400, 260, 600, 300, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const title = this.add
      .text(400, 150, `CHAMBER FAILED`, {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: PALETTE.gateLocked.toString(16).padStart(6, '0'),
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const detail = this.add
      .text(
        400,
        200,
        `You ran out of loops (${this.currentRoom.parLoops}).\nYour echoes couldn't satisfy the chamber in time.`,
        {
          fontFamily: 'monospace',
          fontSize: '13px',
          color: '#2d3748',
          align: 'center',
        }
      )
      .setOrigin(0.5);

    const isCustom = this.mode === 'custom';
    const retryBtn = this.add
      .text(isCustom ? 210 : 300, 320, '[ RETRY ]', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#fbf8f2',
        backgroundColor: PALETTE.ink.toString(16).padStart(6, '0'),
        padding: { x: 18, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerover', () => retryBtn.setColor(PALETTE.brassSoft.toString(16).padStart(6, '0')))
      .on('pointerout', () => retryBtn.setColor('#fbf8f2'))
      .on('pointerdown', () => {
        sfx.switchOn();
        this.retryRoom();
      });

    const menuBtn = this.add
      .text(isCustom ? 590 : 500, 320, '[ MENU ]', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#1e242b',
        backgroundColor: '#e3dac9',
        padding: { x: 18, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.gameOverOverlay?.destroy();
        this.gameOverOverlay = undefined;
        this.exitToMenu();
      });

    const gameOverButtons: Phaser.GameObjects.Text[] = [retryBtn, menuBtn];
    if (isCustom) {
      const editorBtn = this.add
        .text(400, 320, '[ EDITOR ]', {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#fbf8f2',
          backgroundColor: '#2b6cb0',
          padding: { x: 16, y: 11 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          sfx.switchOn();
          this.exitToEditor();
        });
      gameOverButtons.splice(1, 0, editorBtn);
    }

    container.add([backdrop, panel, title, detail, ...gameOverButtons]);
    this.gameOverOverlay = container;
  }

  private retryRoom(): void {
    this.gameOverOverlay?.destroy();
    this.gameOverOverlay = undefined;
    this.loadRoom(this.roomIndex);
  }

  private startNextLoop(): void {
    if (this.currentSamples.length > 0) {
      this.echoes.push({
        id: this.loopIndex,
        samples: [...this.currentSamples],
      });
    }
    this.loopIndex += 1;
    if (this.demoActive) {
      this.demoLoopIdx += 1;
      this.demoWpIdx = 0;
    }
    this.roomTimeUsed += this.loopElapsed;
    this.loopElapsed = 0;
    this.currentSamples = [];
    this.sampleAccumulator = 0;
    this.switchTimers.clear();
    this.switchWasActive.clear();
    this.collectedOrbs.clear();
    this.sequenceProgress = 0;
    this.sequenceComplete = false;
    this.resetPlayerToSpawn();
  }

  private resetPlayerToSpawn(): void {
    const { x, y } = this.currentRoom.spawn;
    this.swapUsedThisLoop = false;
    this.ghostUsedThisLoop = false;
    this.ghostActiveTimer = 0;
    this.player.setPosition(x, y);
    this.playerShadow.setPosition(x, y + 12);
    this.currentSamples.push({ t: 0, x, y });

    if (this.activeModifiers.has('echo_shockwave')) {
      for (const sw of this.currentRoom.switches) {
        if (sw.echoOnly) continue;
        if (Math.hypot(sw.x - x, sw.y - y) <= 140) {
          this.switchTimers.set(sw.id, Math.max(this.switchTimers.get(sw.id) ?? 0, 2.2));
        }
      }
    }
  }

  private drawStaticRoom(): void {
    const room = this.currentRoom;
    this.worldGraphics.clear();

    // Room interior uses the same cream paper as the main menu.
    this.worldGraphics.fillStyle(PALETTE.paper, 1);
    this.worldGraphics.fillRect(14, 66, room.width - 28, room.height - 80);

    this.worldGraphics.lineStyle(2.5, PALETTE.ink, 0.85);
    this.worldGraphics.strokeRect(14, 66, room.width - 28, room.height - 80);

    // Subtle conduit lines from switches to exit gate so links are obvious at a glance
    const exitCenterX = room.exitPos.x + room.exitPos.width / 2;
    const exitCenterY = room.exitPos.y + room.exitPos.height / 2;
    this.worldGraphics.lineStyle(1.5, PALETTE.grid, 0.8);
    for (const sw of room.switches) {
      this.worldGraphics.lineBetween(sw.x, sw.y, exitCenterX, exitCenterY);
    }

    for (const w of room.walls) {
      this.worldGraphics.fillStyle(PALETTE.ink, 0.9);
      this.worldGraphics.fillRect(w.x, w.y, w.width, w.height);
      this.worldGraphics.fillStyle(PALETTE.brass, 0.18);
      this.worldGraphics.fillRect(w.x, w.y, w.width, 3);
    }

    for (const water of room.water) {
      this.worldGraphics.fillStyle(PALETTE.waterDeep, 0.92);
      this.worldGraphics.fillRect(water.x, water.y, water.width, water.height);
      this.worldGraphics.fillStyle(PALETTE.water, 0.88);
      this.worldGraphics.fillRect(water.x + 3, water.y + 3, water.width - 6, water.height - 6);
      this.worldGraphics.lineStyle(1.5, PALETTE.waterSoft, 0.55);
      for (let x = water.x + 12; x < water.x + water.width - 12; x += 26) {
        this.worldGraphics.lineBetween(x, water.y + 10, x + 12, water.y + 10);
        this.worldGraphics.lineBetween(
          x,
          water.y + water.height - 10,
          x + 12,
          water.y + water.height - 10
        );
      }
    }

    for (const tp of room.teleporters) {
      this.worldGraphics.lineStyle(2, PALETTE.teleport, 0.5);
      this.worldGraphics.lineBetween(tp.ax, tp.ay, tp.bx, tp.by);
      for (const pad of [
        { x: tp.ax, y: tp.ay },
        { x: tp.bx, y: tp.by },
      ]) {
        this.worldGraphics.lineStyle(3, PALETTE.teleport, 0.9);
        this.worldGraphics.strokeCircle(pad.x, pad.y, tp.radius);
        this.worldGraphics.lineStyle(1.5, PALETTE.teleportSoft, 0.9);
        this.worldGraphics.strokeCircle(pad.x, pad.y, tp.radius - 6);
      }
    }
  }

  private renderDynamicWorld(gateOpen: boolean): void {
    const room = this.currentRoom;
    this.dynamicGraphics.clear();

    const exitCenterX = room.exitPos.x + room.exitPos.width / 2;
    const exitCenterY = room.exitPos.y + room.exitPos.height / 2;

    for (const sw of room.switches) {
      const active = this.switchWasActive.get(sw.id) ?? false;
      const idleColor = sw.echoOnly ? PALETTE.echoSoft : PALETTE.brassSoft;
      this.dynamicGraphics.lineStyle(2, active ? PALETTE.gateOpen : idleColor, active ? 0.85 : 0.4);
      this.dynamicGraphics.lineBetween(sw.x, sw.y, exitCenterX, exitCenterY);

      this.dynamicGraphics.fillStyle(active ? PALETTE.gateOpen : idleColor, 0.65);
      this.dynamicGraphics.fillCircle(sw.x, sw.y, sw.radius);
      this.dynamicGraphics.lineStyle(2, sw.echoOnly ? PALETTE.echoInk : PALETTE.ink, 0.9);
      this.dynamicGraphics.strokeCircle(sw.x, sw.y, sw.radius);
    }

    for (const orb of room.orbs) {
      const collected = this.collectedOrbs.has(orb.id);
      this.dynamicGraphics.fillStyle(collected ? PALETTE.grid : PALETTE.orbSoft, collected ? 0.4 : 0.9);
      this.dynamicGraphics.fillCircle(orb.x, orb.y, orb.radius);
      this.dynamicGraphics.lineStyle(2, collected ? PALETTE.grid : PALETTE.orb, collected ? 0.5 : 1);
      this.dynamicGraphics.strokeCircle(orb.x, orb.y, orb.radius);
      if (!collected) {
        this.dynamicGraphics.fillStyle(0xffffff, 0.85);
        this.dynamicGraphics.fillCircle(orb.x - 3, orb.y - 3, 3);
      }
    }

    for (const laser of room.lasers) {
      const state = this.getLaserState(laser);
      if (state === 'ON') {
        this.dynamicGraphics.lineStyle(4, PALETTE.laser, 0.95);
      } else if (state === 'WARN') {
        this.dynamicGraphics.lineStyle(2.5, PALETTE.brass, 0.85);
      } else {
        this.dynamicGraphics.lineStyle(1.5, PALETTE.laser, 0.22);
      }
      this.dynamicGraphics.lineBetween(laser.x1, laser.y1, laser.x2, laser.y2);
    }

    for (const { bot, x, y } of this.botPositionsAt(this.loopElapsed)) {
      this.dynamicGraphics.fillStyle(PALETTE.bot, 0.95);
      this.dynamicGraphics.fillCircle(x, y, bot.radius);
      this.dynamicGraphics.lineStyle(2, PALETTE.ink, 0.9);
      this.dynamicGraphics.strokeCircle(x, y, bot.radius);
      this.dynamicGraphics.fillStyle(PALETTE.botSoft, 0.9);
      this.dynamicGraphics.fillCircle(x - bot.radius * 0.3, y - bot.radius * 0.3, bot.radius * 0.35);
    }

    const isEchoGate = room.winCondition === 'echoGate';
    const { x, y, width, height } = room.exitPos;
    const realOpen = isEchoGate ? true : gateOpen;
    const realColor = realOpen ? PALETTE.gateOpen : PALETTE.gateLocked;
    this.dynamicGraphics.fillStyle(realColor, realOpen ? 0.25 : 0.14);
    this.dynamicGraphics.fillRect(x, y, width, height);
    this.dynamicGraphics.lineStyle(2.5, realColor, 0.95);
    this.dynamicGraphics.strokeRect(x, y, width, height);

    const echoGate = room.echoGatePos;
    if (isEchoGate && echoGate) {
      const echoColor = gateOpen ? PALETTE.gateOpen : PALETTE.echoInk;
      this.dynamicGraphics.fillStyle(echoColor, gateOpen ? 0.25 : 0.16);
      this.dynamicGraphics.fillRect(echoGate.x, echoGate.y, echoGate.width, echoGate.height);
      this.dynamicGraphics.lineStyle(2.5, echoColor, 0.95);
      this.dynamicGraphics.strokeRect(echoGate.x, echoGate.y, echoGate.width, echoGate.height);
      this.dynamicGraphics.lineStyle(2, PALETTE.echoInk, 0.5);
      this.dynamicGraphics.strokeRect(
        echoGate.x + 6,
        echoGate.y + 6,
        echoGate.width - 12,
        echoGate.height - 12
      );
    }

    this.renderPlayer();
  }

  private renderPlayer(): void {
    const p = this.player;
    const dashing = this.dashActiveTimer > 0;
    const ghosting = this.ghostActiveTimer > 0;
    const alpha = dashing ? 0.6 : ghosting ? 0.45 : 1;
    const r = 14;

    // Outer ring.
    this.dynamicGraphics.lineStyle(2.5, PALETTE.ink, alpha);
    this.dynamicGraphics.strokeCircle(p.x, p.y, r);

    // Body with a darker lower half for depth.
    this.dynamicGraphics.fillStyle(PALETTE.brass, 0.95 * alpha);
    this.dynamicGraphics.fillCircle(p.x, p.y, r);
    this.dynamicGraphics.fillStyle(PALETTE.ink, 0.22 * alpha);
    this.dynamicGraphics.fillEllipse(p.x, p.y + r * 0.45, r * 1.9, r * 0.9);

    // Specular highlight.
    this.dynamicGraphics.fillStyle(0xffffff, 0.55 * alpha);
    this.dynamicGraphics.fillCircle(p.x - r * 0.32, p.y - r * 0.38, r * 0.32);
  }

  private syncEchoBadges(count: number): void {
    while (this.echoBadges.length < count) {
      const badge = this.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontSize: '10px',
          color: '#1e242b',
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      this.echoBadges.push(badge);
    }
    while (this.echoBadges.length > count) {
      const popped = this.echoBadges.pop();
      popped?.destroy();
    }
  }

  private renderEchoes(echoPositions: { x: number; y: number; id: number }[]): void {
    this.echoGraphics.clear();
    this.syncEchoBadges(echoPositions.length);

    echoPositions.forEach((ep, idx) => {
      // Push current position into this echo's afterimage trail.
      let trail = this.echoTrails.get(ep.id);
      if (!trail) {
        trail = [];
        this.echoTrails.set(ep.id, trail);
      }
      trail.push({ x: ep.x, y: ep.y, life: 0.35 });
      if (trail.length > 10) trail.shift();

      // Afterimage trail: fading translucent circles behind the echo.
      trail.forEach((pt, i) => {
        const t = i / Math.max(1, trail.length - 1);
        const a = t * 0.35;
        this.echoGraphics.fillStyle(PALETTE.echoSoft, a);
        this.echoGraphics.fillCircle(pt.x, pt.y, 12 * (0.4 + t * 0.6));
      });

      // Translucent body.
      this.echoGraphics.fillStyle(PALETTE.echoSoft, 0.6);
      this.echoGraphics.fillCircle(ep.x, ep.y, 13);

      // Scanlines clipped to the echo circle.
      this.echoGraphics.lineStyle(1, PALETTE.echoInk, 0.5);
      for (let ly = ep.y - 13; ly <= ep.y + 13; ly += 3) {
        const dy = ly - ep.y;
        const halfWidth = Math.sqrt(Math.max(0, 13 * 13 - dy * dy));
        this.echoGraphics.lineBetween(ep.x - halfWidth, ly, ep.x + halfWidth, ly);
      }

      // Outer ring.
      this.echoGraphics.lineStyle(2, PALETTE.echoInk, 0.9);
      this.echoGraphics.strokeCircle(ep.x, ep.y, 13);

      const badge = this.echoBadges[idx];
      if (badge) {
        badge.setPosition(ep.x, ep.y - 20);
        badge.setText(`E${ep.id}`);
        badge.setColor(this.hex(PALETTE.ink));
      }
    });

    // Decay trail lives and prune dead echoes.
    this.echoTrails.forEach((trail, id) => {
      const alive = echoPositions.some((ep) => ep.id === id);
      if (!alive && trail.length > 0) {
        trail.forEach((pt) => {
          pt.life -= 0.05;
        });
      }
    });
  }

  private renderMood(): void {
    const room = this.currentRoom;
    const g = this.moodGraphics;
    g.clear();

    if (this.rewindTimer > 0) {
      const t = this.rewindTimer / 0.35;
      g.fillStyle(PALETTE.paper, 0.35 * t);
      g.fillRect(0, 0, room.width, room.height);
      g.lineStyle(4, PALETTE.echoInk, 0.6 * t);
      g.strokeRect(0, 0, room.width, room.height);
    }
  }

  private updateHud(gateOpen: boolean): void {
    const remaining = Math.max(0, this.effectiveLoopDuration - this.loopElapsed).toFixed(1);
    const parts: string[] = [
      `${this.currentRoom.title}  |  LOOP ${this.loopIndex}/${this.currentRoom.parLoops}`,
    ];
    if (this.currentRoom.orbs.length > 0) {
      parts.push(`ORBS ${this.collectedOrbs.size}/${this.currentRoom.orbs.length}`);
    }
    const sequence = this.currentRoom.switchSequence;
    if (sequence) {
      parts.push(
        this.sequenceComplete
          ? 'SEQUENCE SET'
          : `SEQUENCE ${this.sequenceProgress}/${sequence.length}`
      );
    }
    parts.push(`${remaining}s`);
    parts.push(
      this.currentRoom.winCondition === 'echoGate'
        ? gateOpen
          ? 'EXIT OPEN'
          : 'ECHO GATE LOCKED'
        : gateOpen
          ? 'EXIT OPEN'
          : 'EXIT LOCKED'
    );
    parts.push(`#${this.dailyDateKey}`);
    this.hudText.setText(parts.join('  |  '));

    const moveHint =
      this.settings.scheme === 'wasd'
        ? 'WASD'
        : this.settings.scheme === 'arrows'
          ? 'Arrows'
          : 'Touch D-pad';

    if (this.mode === 'tutorial') {
      const lesson = TUTORIAL_LESSONS[this.roomIndex];
      const number = `${this.roomIndex + 1}/${this.rooms.length}`;
      const goal = lesson ? lesson.goal : '';
      const demoTag = this.demoActive ? 'DEMO ▶ WATCH  •  ' : '';
      this.subHudText.setText(`${demoTag}LESSON ${number} • ${moveHint}: Move • R: End Loop • SKIP ▶  |  ${goal}`);
      return;
    }

    const mods = Array.from(this.activeModifiers);
    const modText = mods.length > 0 ? `MODS: ${mods.join(', ').toUpperCase()}` : 'NO MODS YET';
    const ghostHint = this.activeModifiers.has('ghost_step') ? ' • G: Ghost' : '';
    this.subHudText.setText(
      `${moveHint}: Move • R: End Loop • P/⚙: Pause${ghostHint}  |  ${modText}`
    );
  }

  private togglePause(): void {
    if (this.state === 'PLAYING') {
      this.openPauseOverlay();
    } else if (this.state === 'PAUSED') {
      this.closePauseOverlay();
    }
  }

  private openPauseOverlay(): void {
    this.state = 'PAUSED';

    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, PALETTE.ink, 0.78);
    const panel = this.add
      .rectangle(400, 262, 664, 462, PALETTE.card)
      .setStrokeStyle(3, PALETTE.ink);

    const title = this.add
      .text(400, 62, 'PAUSED // ECHO-DRAFT PROTOCOL', {
        fontFamily: 'monospace',
        fontSize: '17px',
        color: '#1e242b',
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const howTo = this.add
      .text(
        400,
        160,
        [
          'HOW TO PLAY',
          '• Timed LOOP: when it ends, your recorded path becomes an ECHO',
          '  that replays every future loop. Clear each chamber within its loop limit.',
          '• Satisfy every requirement, then reach the EXIT gate in time.',
          '• BLUE pads are ECHO-ONLY: only an echo can trip them.',
          '• GOLD ORBS reset every loop and only YOU can grab them (not echoes).',
          '• SEQUENCE rooms: trip switches in the numbered order shown.',
          '• PURPLE teleport pads (TP) warp you between the linked pair.',
          '• BLUE WATER is impassable — route around it.',
          '• Grey BOTS drift like asteroids; touch one and you respawn at start.',
          '• ECHO GATES: stand in the REAL gate while an echo holds the ECHO gate.',
          '• Finish fast for a TIME-TRIAL bonus on top of your loop score.',
        ].join('\n'),
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#2d3748',
          align: 'center',
          lineSpacing: 2,
        }
      )
      .setOrigin(0.5);

    const controls = this.add
      .text(
        400,
        322,
        [
          'CONTROLS',
          'Move: WASD / Arrow Keys      End Loop: R',
          'Chrono-Dash: SPACE   Phase Swap: E   Ghost Step: G',
          'Pause: P / ESC / ⚙ button      Mute: M',
          'Mobile: enable touch D-pad below',
        ].join('\n'),
        {
          fontFamily: 'monospace',
          fontSize: '11px',
          color: '#4a5568',
          align: 'center',
          lineSpacing: 3,
        }
      )
      .setOrigin(0.5);

    const muteBtn = this.add
      .text(290, 398, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#f0c987',
        padding: { x: 14, y: 9 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.muted = !sfx.muted;
        bgMusic.setMuted(sfx.muted);
        muteBtn.setText(sfx.muted ? '[ 🔇 SOUND: OFF ]' : '[ 🔊 SOUND: ON ]');
        if (!sfx.muted) sfx.switchOn();
      });
    muteBtn.setText(sfx.muted ? '[ 🔇 SOUND: OFF ]' : '[ 🔊 SOUND: ON ]');

    const touchBtn = this.add
      .text(510, 398, '', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: '#1e242b',
        backgroundColor: '#f0c987',
        padding: { x: 14, y: 9 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.touchEnabled = !this.touchEnabled;
        touchBtn.setText(this.touchEnabled ? '[ 📱 TOUCH: ON ]' : '[ 📱 TOUCH: OFF ]');
        this.refreshTouchControls();
      });
    touchBtn.setText(this.touchEnabled ? '[ 📱 TOUCH: ON ]' : '[ 📱 TOUCH: OFF ]');

    const isCustom = this.mode === 'custom';
    const resumeX = isCustom ? 195 : 300;
    const menuX = isCustom ? 605 : 500;

    const resumeBtn = this.add
      .text(resumeX, 452, '[ RESUME ]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#fbf8f2',
        backgroundColor: '#1e242b',
        padding: { x: 18, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.closePauseOverlay();
      });

    const menuBtn = this.add
      .text(menuX, 452, '[ MAIN MENU ]', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: '#1e242b',
        backgroundColor: '#e3dac9',
        padding: { x: 18, y: 11 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.exitToMenu();
      });

    const pauseButtons: Phaser.GameObjects.Text[] = [resumeBtn, menuBtn];
    if (isCustom) {
      const editorBtn = this.add
        .text(400, 452, '[ EDITOR ]', {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: '#fbf8f2',
          backgroundColor: '#2b6cb0',
          padding: { x: 18, y: 11 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          sfx.switchOn();
          this.exitToEditor();
        });
      pauseButtons.splice(1, 0, editorBtn);
    }

    container.add([backdrop, panel, title, howTo, controls, muteBtn, touchBtn, ...pauseButtons]);
    this.pauseOverlay = container;
  }

  private closePauseOverlay(): void {
    this.pauseOverlay?.destroy();
    this.pauseOverlay = undefined;
    if (this.state === 'PAUSED') {
      this.state = 'PLAYING';
    }
  }

  private refreshTouchControls(): void {
    this.touchButtons.forEach((b) => b.destroy());
    this.touchButtons = [];
    if (!this.touchEnabled) return;

    const makeBtn = (
      x: number,
      y: number,
      label: string,
      dir: 'up' | 'down' | 'left' | 'right'
    ) => {
      const btn = this.add
        .text(x, y, label, {
          fontFamily: 'monospace',
          fontSize: '20px',
          color: '#1e242b',
          backgroundColor: '#f0c987',
          padding: { x: 10, y: 8 },
        })
        .setOrigin(0.5)
        .setInteractive({ useHandCursor: true });
      btn.on('pointerdown', () => {
        this.touchDir[dir] = true;
      });
      btn.on('pointerup', () => {
        this.touchDir[dir] = false;
      });
      btn.on('pointerout', () => {
        this.touchDir[dir] = false;
      });
      this.touchButtons.push(btn);
    };

    const cx = 90;
    const cy = 430;
    makeBtn(cx, cy - 42, '▲', 'up');
    makeBtn(cx, cy + 42, '▼', 'down');
    makeBtn(cx - 42, cy, '◀', 'left');
    makeBtn(cx + 42, cy, '▶', 'right');
  }
}