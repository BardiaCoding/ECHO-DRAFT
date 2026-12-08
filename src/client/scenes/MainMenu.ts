import Phaser from 'phaser';
import { sfx } from '../audio/synthSfx';
import { bgMusic } from '../audio/bgMusic';
import {
  DEFAULT_SETTINGS,
  loadSettings,
  saveSettings,
  type ControlScheme,
  type GameMode,
  type GameSettings,
} from '../settings';
import { fitCamera } from './scaleHelper';

type MenuButton = {
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
  caption: Phaser.GameObjects.Text;
};

type SchemePill = {
  scheme: ControlScheme;
  rect: Phaser.GameObjects.Rectangle;
  label: Phaser.GameObjects.Text;
};

const COLOR = {
  paper: '#f4efe6',
  card: 0xfbf8f2,
  cardHover: 0xf0c987,
  ink: '#1e242b',
  inkNum: 0x1e242b,
  brass: '#c87d20',
  muted: '#4a5568',
  active: 0x2f855a,
  echo: 0x2b6cb0,
};

const VOLUME_STEPS = [0, 0.25, 0.5, 0.75, 1];

export class MainMenu extends Phaser.Scene {
  private settings: GameSettings = { ...DEFAULT_SETTINGS };
  private overlay: Phaser.GameObjects.Container | undefined = undefined;
  private schemePills: SchemePill[] = [];
  private volumeRows = new Map<
    'volume' | 'musicVolume',
    { segments: Phaser.GameObjects.Rectangle[]; label: Phaser.GameObjects.Text }
  >();
  private sfxToggle: Phaser.GameObjects.Text | undefined = undefined;
  private audioUnlocked = false;

  constructor() {
    super('MainMenu');
  }

  init(): void {
    this.overlay = undefined;
    this.schemePills = [];
    this.volumeRows.clear();
    this.sfxToggle = undefined;
    this.settings = loadSettings();
  }

  create(): void {
    fitCamera(this);
    this.cameras.main.setBackgroundColor(COLOR.paper);

    const unlock = () => {
      if (!this.audioUnlocked) {
        this.audioUnlocked = true;
        sfx.unlock();
        bgMusic.unlock();
      }
    };
    this.input.on('pointerdown', unlock);
    this.input.keyboard?.on('keydown', unlock);

    this.applyAudio();

    // Decorative grid to echo the in-game chambers.
    const grid = this.add.graphics();
    grid.lineStyle(1, 0xe3dac9, 0.7);
    for (let x = 0; x <= 800; x += 40) grid.lineBetween(x, 0, x, 520);
    for (let y = 0; y <= 520; y += 40) grid.lineBetween(0, y, 800, y);

    this.add
      .text(400, 74, 'ECHO-DRAFT', {
        fontFamily: 'monospace',
        fontSize: '52px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    this.add
      .text(400, 122, 'A TIME-LOOP PUZZLE  //  YOUR PAST SELVES ARE THE KEY', {
        fontFamily: 'monospace',
        fontSize: '13px',
        color: COLOR.brass,
      })
      .setOrigin(0.5);

    const options: { title: string; caption: string; action: () => void }[] = [
      {
        title: 'ADVENTURE',
        caption: '12-chamber campaign — hazard timings re-seed every day',
        action: () => this.startMode('adventure'),
      },
      {
        title: 'DAILY',
        caption: 'One rotating spotlight chamber, today only',
        action: () => this.startMode('daily'),
      },
      {
        title: 'TUTORIAL',
        caption: 'Learn every mechanic, step by step',
        action: () => this.startMode('tutorial'),
      },
      {
        title: 'BUILD YOUR OWN',
        caption: 'Design a chamber and share it with the community',
        action: () => this.scene.start('LevelEditorScene'),
      },
      {
        title: 'COMMUNITY VAULT',
        caption: 'Play chambers built by other players',
        action: () => this.scene.start('LevelBrowserScene'),
      },
      {
        title: 'SETTINGS',
        caption: 'Controls, sound & volume',
        action: () => this.openSettings(),
      },
    ];

    const startY = 168;
    const gap = 58;
    options.forEach((opt, idx) => {
      this.buildButton(400, startY + idx * gap, opt.title, opt.caption, opt.action);
    });

    this.add
      .text(400, 500, 'WASD / Arrows: Move   •   R: End Loop   •   P: Pause', {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);
  }

  private buildButton(
    x: number,
    y: number,
    title: string,
    caption: string,
    action: () => void
  ): MenuButton {
    const rect = this.add
      .rectangle(x, y, 360, 58, COLOR.card)
      .setStrokeStyle(2.5, COLOR.inkNum)
      .setInteractive({ useHandCursor: true });

    const label = this.add
      .text(x, y - 11, title, {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    const captionText = this.add
      .text(x, y + 13, caption, {
        fontFamily: 'monospace',
        fontSize: '11px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);

    rect.on('pointerover', () => rect.setFillStyle(COLOR.cardHover));
    rect.on('pointerout', () => rect.setFillStyle(COLOR.card));
    rect.on('pointerdown', () => {
      sfx.switchOn();
      action();
    });

    return { rect, label, caption: captionText };
  }

  private startMode(mode: GameMode): void {
    this.scene.start('EchoSliceScene', { mode });
  }

  private openSettings(): void {
    const container = this.add.container(0, 0);
    const backdrop = this.add.rectangle(400, 260, 800, 520, COLOR.inkNum, 0.8);
    const panel = this.add
      .rectangle(400, 260, 620, 460, COLOR.card)
      .setStrokeStyle(3, COLOR.inkNum);

    const title = this.add
      .text(400, 62, 'SETTINGS', {
        fontFamily: 'monospace',
        fontSize: '20px',
        color: COLOR.ink,
        fontStyle: 'bold',
      })
      .setOrigin(0.5);

    container.add([backdrop, panel, title]);

    // Control scheme
    container.add(
      this.add
        .text(400, 108, 'CONTROL SCHEME', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: COLOR.brass,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );

    this.schemePills = [];
    const schemes: { id: ControlScheme; label: string }[] = [
      { id: 'wasd', label: 'WASD' },
      { id: 'arrows', label: 'ARROWS' },
      { id: 'touch', label: 'TOUCH' },
    ];
    schemes.forEach((s, idx) => {
      const px = 400 + (idx - 1) * 170;
      const rect = this.add
        .rectangle(px, 146, 150, 44, COLOR.card)
        .setStrokeStyle(2.5, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });
      const label = this.add
        .text(px, 146, s.label, {
          fontFamily: 'monospace',
          fontSize: '14px',
          color: COLOR.ink,
          fontStyle: 'bold',
        })
        .setOrigin(0.5);
      rect.on('pointerdown', () => {
        sfx.switchOn();
        this.settings.scheme = s.id;
        this.persist();
      });
      this.schemePills.push({ scheme: s.id, rect, label });
      container.add([rect, label]);
    });

    // Sound effects toggle
    container.add(
      this.add
        .text(400, 196, 'SOUND EFFECTS', {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: COLOR.brass,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );

    this.sfxToggle = this.add
      .text(400, 234, '', {
        fontFamily: 'monospace',
        fontSize: '14px',
        color: COLOR.ink,
        backgroundColor: '#f0c987',
        padding: { x: 18, y: 10 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        this.settings.sfxEnabled = !this.settings.sfxEnabled;
        if (this.settings.sfxEnabled) sfx.switchOn();
        this.applyAudio();
        this.persist();
      });
    container.add(this.sfxToggle);

    this.buildVolumeRow(container, 'SFX VOLUME', 278, 306, 334, 'volume');
    this.buildVolumeRow(container, 'MUSIC VOLUME', 368, 396, 424, 'musicVolume');

    const backBtn = this.add
      .text(400, 462, '[ BACK ]', {
        fontFamily: 'monospace',
        fontSize: '15px',
        color: '#fbf8f2',
        backgroundColor: '#1e242b',
        padding: { x: 20, y: 12 },
      })
      .setOrigin(0.5)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => {
        sfx.switchOn();
        this.closeSettings();
      });
    container.add(backBtn);

    this.overlay = container;
    this.refreshSettingsUi();
  }

  private buildVolumeRow(
    container: Phaser.GameObjects.Container,
    title: string,
    labelY: number,
    segY: number,
    valY: number,
    key: 'volume' | 'musicVolume'
  ): void {
    container.add(
      this.add
        .text(400, labelY, title, {
          fontFamily: 'monospace',
          fontSize: '12px',
          color: COLOR.brass,
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
    );

    const label = this.add
      .text(400, valY, '', {
        fontFamily: 'monospace',
        fontSize: '12px',
        color: COLOR.muted,
      })
      .setOrigin(0.5);
    container.add(label);

    const segments: Phaser.GameObjects.Rectangle[] = [];
    VOLUME_STEPS.forEach((step, idx) => {
      const sx = 400 + (idx - 2) * 78;
      const seg = this.add
        .rectangle(sx, segY, 70, 30, COLOR.card)
        .setStrokeStyle(2, COLOR.inkNum)
        .setInteractive({ useHandCursor: true });
      seg.on('pointerdown', () => {
        sfx.switchOn();
        this.settings[key] = step;
        this.applyAudio();
        this.persist();
      });
      segments.push(seg);
      container.add(seg);
    });

    this.volumeRows.set(key, { segments, label });
  }

  private refreshSettingsUi(): void {
    for (const pill of this.schemePills) {
      const selected = pill.scheme === this.settings.scheme;
      pill.rect.setFillStyle(selected ? COLOR.active : COLOR.card);
      pill.rect.setStrokeStyle(2.5, selected ? COLOR.active : COLOR.inkNum);
      pill.label.setColor(selected ? '#fbf8f2' : COLOR.ink);
    }

    if (this.sfxToggle) {
      this.sfxToggle.setText(this.settings.sfxEnabled ? '[ 🔊 SOUND: ON ]' : '[ 🔇 SOUND: OFF ]');
    }

    for (const [key, row] of this.volumeRows) {
      const value = this.settings[key];
      row.segments.forEach((seg, idx) => {
        const step = VOLUME_STEPS[idx] ?? 0;
        const filled = step <= value + 0.001 && step > 0;
        const isZero = step === 0 && value === 0;
        seg.setFillStyle(filled || isZero ? COLOR.echo : COLOR.card);
      });
      row.label.setText(value === 0 ? 'MUTED' : `${Math.round(value * 100)}%`);
    }
  }

  private applyAudio(): void {
    sfx.muted = !this.settings.sfxEnabled;
    sfx.volume = this.settings.volume;
    bgMusic.setMuted(!this.settings.sfxEnabled);
    bgMusic.setVolume(this.settings.musicVolume);
  }

  private persist(): void {
    saveSettings(this.settings);
    this.refreshSettingsUi();
  }

  private closeSettings(): void {
    this.overlay?.destroy();
    this.overlay = undefined;
    this.schemePills = [];
    this.volumeRows.clear();
    this.sfxToggle = undefined;
  }
}
